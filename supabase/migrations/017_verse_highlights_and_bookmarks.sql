-- 017_verse_highlights_and_bookmarks.sql
-- Private verse highlights and bookmarks for the Bible Reader and Journey Saved tab (Issue #114).

create table if not exists public.verse_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book text not null,
  chapter integer not null check (chapter >= 1),
  verse integer not null check (verse >= 1),
  color text not null check (color in ('amber', 'sage', 'sky', 'rose', 'lavender')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, book, chapter, verse)
);

create index if not exists idx_verse_highlights_user_book_chapter
  on public.verse_highlights (user_id, book, chapter);

create index if not exists idx_verse_highlights_user_updated
  on public.verse_highlights (user_id, updated_at desc);

alter table public.verse_highlights enable row level security;

create policy "Users can view their own verse highlights"
  on public.verse_highlights for select
  using (auth.uid() = user_id);

create policy "Users can insert their own verse highlights"
  on public.verse_highlights for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own verse highlights"
  on public.verse_highlights for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own verse highlights"
  on public.verse_highlights for delete
  using (auth.uid() = user_id);

create table if not exists public.verse_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book text not null,
  chapter integer not null check (chapter >= 1),
  verse_start integer not null check (verse_start >= 1),
  verse_end integer not null check (verse_end >= verse_start),
  created_at timestamptz not null default now(),
  unique (user_id, book, chapter, verse_start, verse_end)
);

create index if not exists idx_verse_bookmarks_user_created
  on public.verse_bookmarks (user_id, created_at desc);

create index if not exists idx_verse_bookmarks_user_book_chapter
  on public.verse_bookmarks (user_id, book, chapter);

alter table public.verse_bookmarks enable row level security;

create policy "Users can view their own verse bookmarks"
  on public.verse_bookmarks for select
  using (auth.uid() = user_id);

create policy "Users can insert their own verse bookmarks"
  on public.verse_bookmarks for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own verse bookmarks"
  on public.verse_bookmarks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own verse bookmarks"
  on public.verse_bookmarks for delete
  using (auth.uid() = user_id);
