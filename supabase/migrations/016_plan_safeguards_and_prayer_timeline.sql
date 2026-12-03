-- ============================================================================
-- Migration: 016_plan_safeguards_and_prayer_timeline.sql
-- Description:
--   Issue #42: Circle shared reading plan safeguards (attribution & undo)
--     1. Allow nullable plan_id/plan_title on circle_plan_updates (for clears)
--     2. Add previous_plan_id & previous_plan_title for Undo / Restore
--   Issue #116: Prayer Updates / Timeline & Open Duration
--     3. Add expires_at to prayer_requests (optional open duration)
--     4. Create prayer_updates table + RLS + Realtime
--     5. Extend notifications kind check & trigger for prayer_update
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CIRCLE_PLAN_UPDATES: NULLABLE PLAN FIELDS + PREVIOUS PLAN FOR UNDO
-- ----------------------------------------------------------------------------
alter table public.circle_plan_updates
  alter column plan_id drop not null,
  alter column plan_title drop not null;

alter table public.circle_plan_updates
  add column if not exists previous_plan_id text,
  add column if not exists previous_plan_title text;

-- ----------------------------------------------------------------------------
-- 2. PRAYER_REQUESTS: OPTIONAL EXPIRATION / OPEN DURATION
-- ----------------------------------------------------------------------------
alter table public.prayer_requests
  add column if not exists expires_at timestamptz;

-- ----------------------------------------------------------------------------
-- 3. PRAYER_UPDATES TABLE (Author-only timeline updates & answered praise notes)
-- ----------------------------------------------------------------------------
create table if not exists public.prayer_updates (
  id uuid primary key default gen_random_uuid(),
  prayer_id uuid not null references public.prayer_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'update' check (kind in ('update', 'answered')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_prayer_updates_prayer_created
  on public.prayer_updates (prayer_id, created_at asc);

alter table public.prayer_updates enable row level security;

drop policy if exists "Prayer updates viewable by circle members" on public.prayer_updates;
create policy "Prayer updates viewable by circle members"
  on public.prayer_updates for select
  to authenticated
  using (
    exists (
      select 1
      from public.prayer_requests pr
      where pr.id = prayer_id
        and public.is_circle_member(pr.circle_id)
    )
  );

drop policy if exists "Prayer authors can post updates" on public.prayer_updates;
create policy "Prayer authors can post updates"
  on public.prayer_updates for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.prayer_requests pr
      where pr.id = prayer_id
        and pr.user_id = auth.uid()
        and public.is_circle_member(pr.circle_id)
    )
  );

drop policy if exists "Prayer authors can delete their updates" on public.prayer_updates;
create policy "Prayer authors can delete their updates"
  on public.prayer_updates for delete
  to authenticated
  using (auth.uid() = user_id);

alter publication supabase_realtime add table public.prayer_updates;

-- ----------------------------------------------------------------------------
-- 4. NOTIFICATIONS: EXTEND KIND & ADD PRAYER_UPDATE TRIGGER
-- ----------------------------------------------------------------------------
alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('prayer_tap', 'thread_reply', 'mention', 'verse_note', 'prayer_update'));

create or replace function public.notify_on_prayer_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prayer record;
  v_actor_name text;
  v_title text;
  v_body text;
  v_href text;
begin
  select pr.id, pr.circle_id, pr.user_id, pr.content
  into v_prayer
  from public.prayer_requests pr
  where pr.id = NEW.prayer_id;

  if not found then
    return NEW;
  end if;

  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend')
  into v_actor_name
  from public.profiles p
  where p.id = NEW.user_id;

  if NEW.kind = 'answered' then
    v_title := v_actor_name || ' shared an answered prayer';
  else
    v_title := v_actor_name || ' posted a prayer update';
  end if;

  v_body := nullif(left(trim(coalesce(NEW.content, '')), 80), '');
  v_href := '/circles/' || v_prayer.circle_id::text;

  insert into public.notifications (
    user_id, actor_id, kind, circle_id, source_id, title, body, href
  )
  select distinct
    resp.user_id,
    NEW.user_id,
    'prayer_update',
    v_prayer.circle_id,
    NEW.prayer_id,
    v_title,
    v_body,
    v_href
  from public.prayer_responses resp
  where resp.prayer_id = NEW.prayer_id
    and resp.user_id <> NEW.user_id;

  return NEW;
end;
$$;

drop trigger if exists trg_notify_on_prayer_update on public.prayer_updates;
create trigger trg_notify_on_prayer_update
  after insert on public.prayer_updates
  for each row
  execute function public.notify_on_prayer_update();
