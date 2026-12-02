-- ============================================================================
-- Migration: 014_notifications_and_push_expansion.sql
-- Description:
--   Issue #115: Unified In-App Notifications & Cross-Device Mark-as-Read State
--     1. Extend user_read_states scope_type for 'circle_activity' & 'circle_plan_update'
--     2. Create public.notifications table + RLS + Realtime
--     3. SECURITY DEFINER triggers for prayer taps, thread replies, mentions,
--        and shared verse notes
--   Issue #109: Expand Web Push to DMs, Circle chat & Prayer Requests
--     4. get_event_push_subscriptions(p_circle_id, p_friendship_id) RPC
--     5. prune_stale_push_endpoints(p_endpoints) RPC
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTEND user_read_states FOR CROSS-DEVICE ACTIVITY & PLAN UPDATE DISMISS
-- ----------------------------------------------------------------------------
alter table public.user_read_states
  drop constraint if exists user_read_states_scope_type_check;

alter table public.user_read_states
  add constraint user_read_states_scope_type_check
  check (scope_type in ('circle', 'dm', 'circle_activity', 'circle_plan_update'));

-- ----------------------------------------------------------------------------
-- 2. UNIFIED NOTIFICATIONS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('prayer_tap', 'thread_reply', 'mention', 'verse_note')),
  circle_id uuid references public.circles(id) on delete cascade,
  friendship_id uuid references public.friendships(id) on delete cascade,
  source_id uuid,
  title text not null,
  body text,
  href text not null,
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null and dismissed_at is null;

alter table public.notifications enable row level security;

drop policy if exists "Notifications are private to owner (select)" on public.notifications;
create policy "Notifications are private to owner (select)"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Notifications are private to owner (update)" on public.notifications;
create policy "Notifications are private to owner (update)"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Notifications are private to owner (delete)" on public.notifications;
create policy "Notifications are private to owner (delete)"
  on public.notifications for delete
  to authenticated
  using (auth.uid() = user_id);

alter publication supabase_realtime add table public.notifications;

-- ----------------------------------------------------------------------------
-- 3. NOTIFICATION TRIGGERS (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 3a. Prayer tap on a chat message (message_prayer_responses)
create or replace function public.notify_on_message_prayer_response()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg record;
  v_actor_name text;
  v_href text;
begin
  select m.id, m.sender_id, m.circle_id, m.friendship_id, m.content
  into v_msg
  from public.messages m
  where m.id = NEW.message_id;

  if not found or v_msg.sender_id is null or v_msg.sender_id = NEW.user_id then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  v_href := case
    when v_msg.friendship_id is not null then '/dm/' || v_msg.friendship_id::text
    when v_msg.circle_id is not null then '/circles/' || v_msg.circle_id::text
    else '/social'
  end;

  insert into public.notifications (
    user_id, actor_id, kind, circle_id, friendship_id, source_id, title, body, href
  ) values (
    v_msg.sender_id,
    NEW.user_id,
    'prayer_tap',
    v_msg.circle_id,
    v_msg.friendship_id,
    v_msg.id,
    v_actor_name || ' prayed for you',
    nullif(left(trim(coalesce(v_msg.content, '')), 80), ''),
    v_href
  );

  return NEW;
end;
$$;

drop trigger if exists trg_notify_message_prayer_response on public.message_prayer_responses;
create trigger trg_notify_message_prayer_response
  after insert on public.message_prayer_responses
  for each row
  execute function public.notify_on_message_prayer_response();

-- 3b. Prayer tap on a Circle prayer request (prayer_responses)
create or replace function public.notify_on_prayer_response()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req record;
  v_actor_name text;
begin
  select pr.id, pr.user_id, pr.circle_id, pr.content
  into v_req
  from public.prayer_requests pr
  where pr.id = NEW.prayer_id;

  if not found or v_req.user_id is null or v_req.user_id = NEW.user_id then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  insert into public.notifications (
    user_id, actor_id, kind, circle_id, source_id, title, body, href
  ) values (
    v_req.user_id,
    NEW.user_id,
    'prayer_tap',
    v_req.circle_id,
    v_req.id,
    v_actor_name || ' prayed for your request',
    nullif(left(trim(coalesce(v_req.content, '')), 80), ''),
    '/circles/' || v_req.circle_id::text
  );

  return NEW;
end;
$$;

drop trigger if exists trg_notify_prayer_response on public.prayer_responses;
create trigger trg_notify_prayer_response
  after insert on public.prayer_responses
  for each row
  execute function public.notify_on_prayer_response();

-- 3c. Circle thread replies & @mentions (messages)
create or replace function public.notify_on_circle_message_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
  v_circle_name text;
  v_parent_sender_id uuid;
  v_href text;
  v_snippet text;
  v_member record;
  v_first_name text;
  v_full_name text;
begin
  -- Only Circle group messages (not 1-on-1 DMs)
  if NEW.circle_id is null or NEW.recipient_id is not null or NEW.friendship_id is not null then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'Someone')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.sender_id;

  select coalesce(c.name, 'your Circle')
  into v_circle_name
  from public.circles c
  where c.id = NEW.circle_id;

  v_href := '/circles/' || NEW.circle_id::text;
  v_snippet := nullif(left(trim(coalesce(NEW.content, '')), 80), '');

  -- Thread reply notification to parent message author
  if NEW.parent_id is not null then
    select m.sender_id
    into v_parent_sender_id
    from public.messages m
    where m.id = NEW.parent_id;

    if v_parent_sender_id is not null and v_parent_sender_id <> NEW.sender_id then
      insert into public.notifications (
        user_id, actor_id, kind, circle_id, source_id, title, body, href
      ) values (
        v_parent_sender_id,
        NEW.sender_id,
        'thread_reply',
        NEW.circle_id,
        NEW.id,
        v_actor_name || ' replied in ' || v_circle_name,
        v_snippet,
        v_href
      );
    end if;
  end if;

  -- @mention notifications to mentioned Circle members
  if position('@' in coalesce(NEW.content, '')) > 0 then
    for v_member in
      select cm.user_id, p.display_name
      from public.circle_members cm
      join public.profiles p on p.id = cm.user_id
      where cm.circle_id = NEW.circle_id
        and cm.user_id <> NEW.sender_id
        and (v_parent_sender_id is null or cm.user_id <> v_parent_sender_id)
    loop
      v_full_name := trim(coalesce(v_member.display_name, ''));
      v_first_name := split_part(v_full_name, ' ', 1);

      if (
        (length(v_first_name) >= 2 and lower(NEW.content) ~ ('(^|[^a-z0-9_])@' || regexp_replace(lower(v_first_name), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g') || '([^a-z0-9_]|$)'))
        or (length(v_full_name) >= 2 and lower(NEW.content) ~ ('(^|[^a-z0-9_])@' || regexp_replace(lower(v_full_name), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g') || '([^a-z0-9_]|$)'))
      ) then
        insert into public.notifications (
          user_id, actor_id, kind, circle_id, source_id, title, body, href
        ) values (
          v_member.user_id,
          NEW.sender_id,
          'mention',
          NEW.circle_id,
          NEW.id,
          v_actor_name || ' mentioned you in ' || v_circle_name,
          v_snippet,
          v_href
        );
      end if;
    end loop;
  end if;

  return NEW;
end;
$$;

drop trigger if exists trg_notify_circle_message_events on public.messages;
create trigger trg_notify_circle_message_events
  after insert on public.messages
  for each row
  execute function public.notify_on_circle_message_events();

-- 3d. Shared verse notes / reflections (verse_notes)
create or replace function public.notify_on_verse_note_shared()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
  v_ref text;
  v_href text;
begin
  if NEW.visibility = 'private' then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  v_ref := NEW.book || ' ' || NEW.chapter::text || ':' || NEW.verse_start::text ||
    case when NEW.verse_end > NEW.verse_start then '-' || NEW.verse_end::text else '' end;
  v_href := '/reader?book=' || replace(NEW.book, ' ', '+') || '&chapter=' || NEW.chapter::text;

  if NEW.visibility = 'circles' and cardinality(NEW.target_circle_ids) > 0 then
    insert into public.notifications (
      user_id, actor_id, kind, circle_id, source_id, title, body, href
    )
    select distinct on (cm.user_id)
      cm.user_id,
      NEW.user_id,
      'verse_note',
      cm.circle_id,
      NEW.id,
      v_actor_name || ' shared a note on ' || v_ref,
      nullif(left(trim(coalesce(NEW.content, '')), 80), ''),
      v_href
    from public.circle_members cm
    where cm.circle_id = any(NEW.target_circle_ids)
      and cm.user_id <> NEW.user_id;
  elsif NEW.visibility = 'friends' then
    insert into public.notifications (
      user_id, actor_id, kind, friendship_id, source_id, title, body, href
    )
    select
      case when f.requester_id = NEW.user_id then f.addressee_id else f.requester_id end,
      NEW.user_id,
      'verse_note',
      f.id,
      NEW.id,
      v_actor_name || ' shared a note on ' || v_ref,
      nullif(left(trim(coalesce(NEW.content, '')), 80), ''),
      v_href
    from public.friendships f
    where f.status = 'accepted'
      and (f.requester_id = NEW.user_id or f.addressee_id = NEW.user_id);
  end if;

  return NEW;
end;
$$;

drop trigger if exists trg_notify_verse_note_shared on public.verse_notes;
create trigger trg_notify_verse_note_shared
  after insert on public.verse_notes
  for each row
  execute function public.notify_on_verse_note_shared();

-- ----------------------------------------------------------------------------
-- 4. WEB PUSH EXPANSION RPCS (Issue #109)
-- ----------------------------------------------------------------------------
create or replace function public.get_event_push_subscriptions(
  p_circle_id uuid default null,
  p_friendship_id uuid default null
)
returns table (
  user_id uuid,
  endpoint text,
  p256dh text,
  auth text
)
language sql
security definer
set search_path = public
stable
as $$
  select ps.user_id, ps.endpoint, ps.p256dh, ps.auth
  from public.push_subscriptions ps
  where auth.uid() is not null
    and ps.user_id <> auth.uid()
    and (
      (
        p_friendship_id is not null
        and exists (
          select 1
          from public.friendships f
          where f.id = p_friendship_id
            and f.status = 'accepted'
            and auth.uid() in (f.requester_id, f.addressee_id)
            and ps.user_id in (f.requester_id, f.addressee_id)
        )
      )
      or (
        p_friendship_id is null
        and p_circle_id is not null
        and public.is_circle_member(p_circle_id)
        and exists (
          select 1
          from public.circle_members cm
          where cm.circle_id = p_circle_id
            and cm.user_id = ps.user_id
        )
      )
    );
$$;

create or replace function public.prune_stale_push_endpoints(
  p_endpoints text[]
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count int := 0;
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;

  if p_endpoints is null or cardinality(p_endpoints) = 0 then
    return 0;
  end if;

  delete from public.push_subscriptions ps
  where ps.endpoint = any(p_endpoints)
    and (
      ps.user_id = auth.uid()
      or public.are_friends(ps.user_id)
      or exists (
        select 1
        from public.circle_members cm1
        join public.circle_members cm2 on cm1.circle_id = cm2.circle_id
        where cm1.user_id = auth.uid()
          and cm2.user_id = ps.user_id
      )
    );

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
