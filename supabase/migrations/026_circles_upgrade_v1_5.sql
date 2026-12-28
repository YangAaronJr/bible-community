-- ============================================================================
-- Migration 026: v1.5.0 Circles Upgrade (#212, #213, #215)
--   1. circle_weekly_anchors (#212): Pinned "Verse of the Week" per Circle
--   2. circle_remembrance_stones (#213): Standalone Praise/Testimony &
--      Finished-Book Milestone stones for Stones of Remembrance
--   3. circle_gatherings extensions (#215): Linked Scripture passage & Circle Doc
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CIRCLE_WEEKLY_ANCHORS (#212)
-- ----------------------------------------------------------------------------
create table if not exists public.circle_weekly_anchors (
  circle_id uuid primary key references public.circles(id) on delete cascade,
  book text not null check (char_length(trim(book)) > 0 and char_length(book) <= 60),
  chapter integer not null check (chapter >= 1 and chapter <= 150),
  verse_start integer not null check (verse_start >= 1 and verse_start <= 176),
  verse_end integer not null check (verse_end >= verse_start and verse_end <= 176),
  note text check (note is null or char_length(note) <= 240),
  pinned_by uuid not null references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now()
);

alter table public.circle_weekly_anchors enable row level security;

drop policy if exists "Circle members can view weekly anchor" on public.circle_weekly_anchors;
create policy "Circle members can view weekly anchor"
  on public.circle_weekly_anchors for select
  to authenticated
  using (public.is_circle_member(circle_id));

drop policy if exists "Circle members can insert weekly anchor" on public.circle_weekly_anchors;
create policy "Circle members can insert weekly anchor"
  on public.circle_weekly_anchors for insert
  to authenticated
  with check (
    pinned_by = auth.uid()
    and public.is_circle_member(circle_id)
  );

drop policy if exists "Circle members can update weekly anchor" on public.circle_weekly_anchors;
create policy "Circle members can update weekly anchor"
  on public.circle_weekly_anchors for update
  to authenticated
  using (public.is_circle_member(circle_id))
  with check (
    pinned_by = auth.uid()
    and public.is_circle_member(circle_id)
  );

drop policy if exists "Circle members can delete weekly anchor" on public.circle_weekly_anchors;
create policy "Circle members can delete weekly anchor"
  on public.circle_weekly_anchors for delete
  to authenticated
  using (public.is_circle_member(circle_id));

-- ----------------------------------------------------------------------------
-- 2. CIRCLE_REMEMBRANCE_STONES (#213)
-- ----------------------------------------------------------------------------
create table if not exists public.circle_remembrance_stones (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('praise', 'milestone')),
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 80),
  body text not null check (char_length(trim(body)) > 0 and char_length(body) <= 600),
  milestone_key text,
  created_at timestamptz not null default now()
);

create index if not exists idx_circle_remembrance_stones_circle_created
  on public.circle_remembrance_stones (circle_id, created_at desc);

create unique index if not exists idx_circle_remembrance_stones_milestone_unique
  on public.circle_remembrance_stones (circle_id, milestone_key)
  where milestone_key is not null;

alter table public.circle_remembrance_stones enable row level security;

drop policy if exists "Circle members can view remembrance stones" on public.circle_remembrance_stones;
create policy "Circle members can view remembrance stones"
  on public.circle_remembrance_stones for select
  to authenticated
  using (public.is_circle_member(circle_id));

drop policy if exists "Circle members can add remembrance stones" on public.circle_remembrance_stones;
create policy "Circle members can add remembrance stones"
  on public.circle_remembrance_stones for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.is_circle_member(circle_id)
  );

drop policy if exists "Authors can delete own remembrance stones" on public.circle_remembrance_stones;
create policy "Authors can delete own remembrance stones"
  on public.circle_remembrance_stones for delete
  to authenticated
  using (
    created_by = auth.uid()
    and public.is_circle_member(circle_id)
  );

-- ----------------------------------------------------------------------------
-- 3. CIRCLE_GATHERINGS LINKED PASSAGE & DOC (#215)
-- ----------------------------------------------------------------------------
alter table public.circle_gatherings
  add column if not exists passage_book text check (passage_book is null or char_length(passage_book) <= 60),
  add column if not exists passage_chapter integer check (passage_chapter is null or (passage_chapter >= 1 and passage_chapter <= 150)),
  add column if not exists linked_doc_id uuid references public.circle_docs(id) on delete set null;
