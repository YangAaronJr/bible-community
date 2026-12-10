-- ============================================================================
-- Migration 018: Reading Plan Lifecycle (#150)
--   1. plan_chapter_progress: per-plan chapter completion separate from
--      cumulative lifetime reading_progress (Journey).
--   2. plan_completions: archive/history of completed reading plans.
--   3. profiles.plan_resting: quiet "Rest for now" state without losing progress.
-- ============================================================================

-- 1. Per-plan chapter progress (strictly private per user)
create table if not exists public.plan_chapter_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_key text not null,
  book text not null,
  chapter integer not null check (chapter >= 1 and chapter <= 150),
  completed_at timestamptz not null default now(),
  unique (user_id, plan_key, book, chapter)
);

create index if not exists idx_plan_chapter_progress_user_plan
  on public.plan_chapter_progress (user_id, plan_key);

alter table public.plan_chapter_progress enable row level security;

drop policy if exists "Plan chapter progress select own" on public.plan_chapter_progress;
create policy "Plan chapter progress select own"
  on public.plan_chapter_progress for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Plan chapter progress insert own" on public.plan_chapter_progress;
create policy "Plan chapter progress insert own"
  on public.plan_chapter_progress for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Plan chapter progress update own" on public.plan_chapter_progress;
create policy "Plan chapter progress update own"
  on public.plan_chapter_progress for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Plan chapter progress delete own" on public.plan_chapter_progress;
create policy "Plan chapter progress delete own"
  on public.plan_chapter_progress for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Completed reading plans archive/history (strictly private per user)
create table if not exists public.plan_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_key text not null,
  plan_title text not null,
  total_chapters integer not null check (total_chapters >= 1),
  completed_at timestamptz not null default now()
);

create index if not exists idx_plan_completions_user_completed
  on public.plan_completions (user_id, completed_at desc);

alter table public.plan_completions enable row level security;

drop policy if exists "Plan completions select own" on public.plan_completions;
create policy "Plan completions select own"
  on public.plan_completions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Plan completions insert own" on public.plan_completions;
create policy "Plan completions insert own"
  on public.plan_completions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Plan completions delete own" on public.plan_completions;
create policy "Plan completions delete own"
  on public.plan_completions for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3. Quiet "Rest for now" flag on profiles
alter table public.profiles
  add column if not exists plan_resting boolean not null default false;
