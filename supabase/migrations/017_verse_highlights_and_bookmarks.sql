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

drop policy if exists "Users can view their own verse highlights" on public.verse_highlights;
create policy "Users can view their own verse highlights"
  on public.verse_highlights for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own verse highlights" on public.verse_highlights;
create policy "Users can insert their own verse highlights"
  on public.verse_highlights for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own verse highlights" on public.verse_highlights;
create policy "Users can update their own verse highlights"
  on public.verse_highlights for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own verse highlights" on public.verse_highlights;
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

drop policy if exists "Users can view their own verse bookmarks" on public.verse_bookmarks;
create policy "Users can view their own verse bookmarks"
  on public.verse_bookmarks for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own verse bookmarks" on public.verse_bookmarks;
create policy "Users can insert their own verse bookmarks"
  on public.verse_bookmarks for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own verse bookmarks" on public.verse_bookmarks;
create policy "Users can update their own verse bookmarks"
  on public.verse_bookmarks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own verse bookmarks" on public.verse_bookmarks;
create policy "Users can delete their own verse bookmarks"
  on public.verse_bookmarks for delete
  using (auth.uid() = user_id);

-- Allow reflections to be shared with both Friends and specific Circles at once
do $$
declare
  v_constraint_name text;
begin
  select c.conname into v_constraint_name
  from pg_constraint c
  where c.conrelid = 'public.verse_notes'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%visibility%';

  if v_constraint_name is not null then
    execute format('alter table public.verse_notes drop constraint %I', v_constraint_name);
  end if;
end $$;

alter table public.verse_notes
  add constraint verse_notes_visibility_check
  check (visibility in ('private', 'friends', 'circles', 'friends_and_circles'));

drop policy if exists "Verse notes readable by owner or targeted peers within 72h" on public.verse_notes;
create policy "Verse notes readable by owner or targeted peers within 72h"
  on public.verse_notes for select
  to authenticated
  using (
    auth.uid() = user_id
    or (
      created_at >= (now() - interval '72 hours')
      and (
        (visibility in ('friends', 'friends_and_circles') and public.are_friends(user_id))
        or (
          visibility in ('circles', 'friends_and_circles')
          and exists (
            select 1
            from unnest(target_circle_ids) as cid
            where public.is_circle_member(cid)
          )
        )
      )
    )
  );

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
  v_href := '/reader?book=' || replace(NEW.book, ' ', '+') || '&chapter=' || NEW.chapter::text || '&verse=' || NEW.verse_start::text;

  if NEW.visibility in ('circles', 'friends_and_circles') and cardinality(NEW.target_circle_ids) > 0 then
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
  end if;

  if NEW.visibility in ('friends', 'friends_and_circles') then
    insert into public.notifications (
      user_id, actor_id, kind, friendship_id, source_id, title, body, href
    )
    select
      case when f.requester_id = NEW.user_id then f.addressee_id else f.requester_id end as recipient_id,
      NEW.user_id,
      'verse_note',
      f.id,
      NEW.id,
      v_actor_name || ' shared a note on ' || v_ref,
      nullif(left(trim(coalesce(NEW.content, '')), 80), ''),
      v_href
    from public.friendships f
    where f.status = 'accepted'
      and (f.requester_id = NEW.user_id or f.addressee_id = NEW.user_id)
      and not (
        NEW.visibility = 'friends_and_circles'
        and cardinality(NEW.target_circle_ids) > 0
        and exists (
          select 1
          from public.circle_members cm
          where cm.circle_id = any(NEW.target_circle_ids)
            and cm.user_id = (case when f.requester_id = NEW.user_id then f.addressee_id else f.requester_id end)
        )
      );
  end if;

  return NEW;
end;
$$;
