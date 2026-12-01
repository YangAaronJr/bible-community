-- 013: Circle leadership transfer, orphan cleanup, and leave_circle RPC

-- Ensure helper exists even if 012 was not previously applied
create or replace function public.is_circle_leader(target_circle_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.circle_members
    where circle_id = target_circle_id
      and user_id = auth.uid()
      and role = 'leader'
  );
$$;

-- Allow circle admins (who are active members) to delete their circle
drop policy if exists "Circle admins can delete circle" on public.circles;
create policy "Circle admins can delete circle"
  on public.circles for delete
  to authenticated
  using (
    public.is_circle_member(id)
    and (
      created_by = auth.uid()
      or public.is_circle_leader(id)
    )
  );

-- Tighten circle_members DELETE policy so only active admins (or self) can delete
drop policy if exists "Members can leave or creator/leader can remove" on public.circle_members;
create policy "Members can leave or creator/leader can remove"
  on public.circle_members for delete
  to authenticated
  using (
    user_id = auth.uid()
    or (
      public.is_circle_member(circle_id)
      and (
        exists (
          select 1
          from public.circles
          where id = circle_id
            and created_by = auth.uid()
        )
        or public.is_circle_leader(circle_id)
      )
    )
  );

-- Atomic RPC for leaving a circle with leadership transfer or empty-circle cleanup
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
  member_count int;
  is_creator boolean;
  has_other_leader boolean;
  has_other_creator_member boolean;
  is_sole_admin boolean;
  effective_successor uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'Unauthorized: You must be signed in to leave a circle.';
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
  into member_count
  from public.circle_members
  where circle_id = target_circle_id;

  -- Last member leaves: delete the circle (cascades to circle_members & circle data)
  if member_count <= 1 then
    delete from public.circles
    where id = target_circle_id;

    return json_build_object(
      'action', 'deleted_circle',
      'circle_id', target_circle_id,
      'successor_user_id', null
    );
  end if;

  is_creator := (target_circle.created_by = caller_id);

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

  is_sole_admin := (is_creator or caller_role = 'leader')
    and not has_other_leader
    and not has_other_creator_member;

  if is_sole_admin and successor_user_id is null then
    raise exception 'Please select a new circle leader before leaving.';
  end if;

  effective_successor := null;

  if successor_user_id is not null then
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

    update public.circles
    set created_by = successor_user_id
    where id = target_circle_id;

    effective_successor := successor_user_id;
  elsif is_creator then
    -- Another leader already exists; hand over created_by so the leaving creator retains no orphaned access
    select user_id
    into effective_successor
    from public.circle_members
    where circle_id = target_circle_id
      and user_id <> caller_id
      and role = 'leader'
    order by joined_at asc
    limit 1;

    if effective_successor is not null then
      update public.circles
      set created_by = effective_successor
      where id = target_circle_id;
    end if;
  end if;

  delete from public.circle_members
  where circle_id = target_circle_id
    and user_id = caller_id;

  return json_build_object(
    'action', case when effective_successor is not null then 'transferred_and_left' else 'left' end,
    'circle_id', target_circle_id,
    'successor_user_id', effective_successor
  );
end;
$$;
