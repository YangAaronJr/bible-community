-- 021: Security RLS, Leadership RPC & Notification Privacy Fixes
-- 1. Lock down circle_members INSERT/UPDATE, circles.created_by, leave_circle & join_circle_by_code.
-- 2. Require status = 'pending' on friendships INSERT.
-- 3. Enforce circle membership on verse_notes target_circle_ids and scope immutability on messages & prayer_requests.
-- 4. Restrict notification triggers (014) to active circle members / accepted friends & same-circle parent_id.
-- 5. Exclude self in get_ring_push_subscriptions, revoke PUBLIC execute on claim_push_subscription, and add hot-path indexes.

-- ----------------------------------------------------------------------------
-- 1. CIRCLE MEMBERS & CIRCLES RLS + RPC HARDENING
-- ----------------------------------------------------------------------------

-- Only a circle's creator may directly insert themselves into circle_members on creation.
-- All other joins must go through public.join_circle_by_code(code).
drop policy if exists "Users can insert themselves as member or circle creator adds them" on public.circle_members;
create policy "Users can insert themselves as member or circle creator adds them"
  on public.circle_members for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.circles c
      where c.id = circle_id
        and c.created_by = auth.uid()
    )
  );

-- Only active circle admins (creator or leader) may update circle_members rows.
drop policy if exists "Members can update their own role if leader or creator updates" on public.circle_members;
create policy "Circle admins can update member roles"
  on public.circle_members for update
  to authenticated
  using (
    public.is_circle_member(circle_id)
    and (
      public.is_circle_leader(circle_id)
      or exists (
        select 1
        from public.circles c
        where c.id = circle_id
          and c.created_by = auth.uid()
      )
    )
  )
  with check (
    public.is_circle_member(circle_id)
    and (
      public.is_circle_leader(circle_id)
      or exists (
        select 1
        from public.circles c
        where c.id = circle_id
          and c.created_by = auth.uid()
      )
    )
  );

-- Prevent direct client updates to circles.created_by (transfers must go through leave_circle).
create or replace function public.guard_circle_owner_column()
returns trigger
language plpgsql
as $$
begin
  if NEW.created_by is distinct from OLD.created_by
     and auth.uid() is not null
     and coalesce(current_setting('app.allow_circle_owner_transfer', true), '') <> 'on' then
    raise exception 'Direct updates to circle owner are not permitted.';
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_guard_circle_owner_column on public.circles;
create trigger trg_guard_circle_owner_column
  before update on public.circles
  for each row
  execute function public.guard_circle_owner_column();

-- Lock circles row FOR UPDATE in join_circle_by_code to avoid concurrent max_members races.
create or replace function public.join_circle_by_code(code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  target_circle record;
  current_count int;
  caller_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'Unauthorized: You must be signed in to join a circle.';
  end if;

  select id, name, max_members
  into target_circle
  from public.circles
  where upper(trim(invite_code)) = upper(trim(code))
  for update;

  if not found then
    raise exception 'Circle not found with invite code "%"', code;
  end if;

  if exists (
    select 1 from public.circle_members
    where circle_id = target_circle.id and user_id = caller_id
  ) then
    return json_build_object(
      'circle_id', target_circle.id,
      'name', target_circle.name,
      'already_member', true
    );
  end if;

  select count(*) into current_count
  from public.circle_members
  where circle_id = target_circle.id;

  if current_count >= target_circle.max_members then
    raise exception 'This Circle is full (maximum % members).', target_circle.max_members;
  end if;

  insert into public.circle_members (circle_id, user_id, role)
  values (target_circle.id, caller_id, 'member');

  return json_build_object(
    'circle_id', target_circle.id,
    'name', target_circle.name,
    'already_member', false
  );
end;
$$;

-- Harden leave_circle: only admins (creator or leader) may pass successor_user_id.
create or replace function public.leave_circle(
  target_circle_id uuid,
  successor_user_id uuid default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid;
  target_circle record;
  caller_role text;
  other_member_count int;
  is_creator boolean;
  is_admin boolean;
  has_other_leader boolean;
  has_other_creator_member boolean;
  is_sole_admin boolean;
  effective_successor uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'Unauthorized: You must be signed in.';
  end if;

  select id, created_by
  into target_circle
  from public.circles
  where id = target_circle_id
  for update;

  if not found then
    raise exception 'Circle not found.';
  end if;

  select role
  into caller_role
  from public.circle_members
  where circle_id = target_circle_id
    and user_id = caller_id;

  if not found then
    raise exception 'You are not a member of this circle.';
  end if;

  select count(*)
  into other_member_count
  from public.circle_members
  where circle_id = target_circle_id
    and user_id <> caller_id;

  if other_member_count = 0 then
    delete from public.circles where id = target_circle_id;
    return json_build_object(
      'circle_deleted', true,
      'transferred_to', null
    );
  end if;

  is_creator := (target_circle.created_by = caller_id);
  is_admin := (is_creator or caller_role = 'leader');

  select exists (
    select 1
    from public.circle_members
    where circle_id = target_circle_id
      and user_id <> caller_id
      and role = 'leader'
  ) into has_other_leader;

  select exists (
    select 1
    from public.circle_members
    where circle_id = target_circle_id
      and user_id = target_circle.created_by
      and user_id <> caller_id
  ) into has_other_creator_member;

  is_sole_admin := is_admin
    and not has_other_leader
    and not has_other_creator_member;

  if is_sole_admin and successor_user_id is null then
    raise exception 'Please select a new circle leader before leaving.';
  end if;

  effective_successor := null;

  if successor_user_id is not null then
    if not is_admin then
      raise exception 'Only a circle leader can assign a successor.';
    end if;

    if successor_user_id = caller_id then
      raise exception 'You cannot select yourself as the new leader.';
    end if;

    if not exists (
      select 1
      from public.circle_members
      where circle_id = target_circle_id
        and user_id = successor_user_id
    ) then
      raise exception 'Selected successor is not a member of this circle.';
    end if;

    update public.circle_members
    set role = 'leader'
    where circle_id = target_circle_id
      and user_id = successor_user_id;

    perform set_config('app.allow_circle_owner_transfer', 'on', true);
    update public.circles
    set created_by = successor_user_id
    where id = target_circle_id;

    effective_successor := successor_user_id;
  elsif is_creator then
    select user_id
    into effective_successor
    from public.circle_members
    where circle_id = target_circle_id
      and user_id <> caller_id
      and role = 'leader'
    order by joined_at asc
    limit 1;

    if effective_successor is not null then
      perform set_config('app.allow_circle_owner_transfer', 'on', true);
      update public.circles
      set created_by = effective_successor
      where id = target_circle_id;
    end if;
  end if;

  delete from public.circle_members
  where circle_id = target_circle_id
    and user_id = caller_id;

  return json_build_object(
    'circle_deleted', false,
    'transferred_to', effective_successor
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. FRIENDSHIPS INSERT RLS (REQUIRE PENDING STATUS)
-- ----------------------------------------------------------------------------

drop policy if exists "Users can send friend requests" on public.friendships;
create policy "Users can send friend requests"
  on public.friendships for insert
  to authenticated
  with check (
    auth.uid() = requester_id
    and requester_id <> addressee_id
    and status = 'pending'
  );

-- ----------------------------------------------------------------------------
-- 3. VERSE NOTES, MESSAGES & PRAYER REQUESTS SCOPE HARDENING
-- ----------------------------------------------------------------------------

drop policy if exists "Users can insert own verse notes" on public.verse_notes;
create policy "Users can insert own verse notes"
  on public.verse_notes for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and not exists (
      select 1
      from unnest(coalesce(target_circle_ids, '{}'::uuid[])) as cid
      where not public.is_circle_member(cid)
    )
  );

drop policy if exists "Users can update own verse notes" on public.verse_notes;
create policy "Users can update own verse notes"
  on public.verse_notes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and not exists (
      select 1
      from unnest(coalesce(target_circle_ids, '{}'::uuid[])) as cid
      where not public.is_circle_member(cid)
    )
  );

-- Messages UPDATE: keep scope/sender/parent immutable and require membership
create or replace function public.guard_message_scope_columns()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and (
    NEW.circle_id is distinct from OLD.circle_id
    or NEW.friendship_id is distinct from OLD.friendship_id
    or NEW.sender_id is distinct from OLD.sender_id
    or NEW.parent_id is distinct from OLD.parent_id
  ) then
    raise exception 'Cannot reassign message scope or author.';
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_guard_message_scope_columns on public.messages;
create trigger trg_guard_message_scope_columns
  before update on public.messages
  for each row
  execute function public.guard_message_scope_columns();

drop policy if exists "Users can update own messages" on public.messages;
create policy "Users can update own messages"
  on public.messages for update
  to authenticated
  using (auth.uid() = sender_id)
  with check (
    auth.uid() = sender_id
    and (
      (circle_id is not null and public.is_circle_member(circle_id))
      or (
        friendship_id is not null
        and exists (
          select 1
          from public.friendships f
          where f.id = friendship_id
            and f.status = 'accepted'
            and auth.uid() in (f.requester_id, f.addressee_id)
        )
      )
    )
  );

-- Prayer requests UPDATE: keep circle_id and user_id immutable and require membership
create or replace function public.guard_prayer_request_scope_columns()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and (
    NEW.circle_id is distinct from OLD.circle_id
    or NEW.user_id is distinct from OLD.user_id
  ) then
    raise exception 'Cannot reassign prayer request circle or author.';
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_guard_prayer_request_scope_columns on public.prayer_requests;
create trigger trg_guard_prayer_request_scope_columns
  before update on public.prayer_requests
  for each row
  execute function public.guard_prayer_request_scope_columns();

drop policy if exists "Authors can update their own prayer requests" on public.prayer_requests;
create policy "Authors can update their own prayer requests"
  on public.prayer_requests for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and public.is_circle_member(circle_id)
  );

