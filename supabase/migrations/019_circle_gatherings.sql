-- 019: Circle Gatherings (Next Gathering card, RSVP & .ics export)

create table if not exists public.circle_gatherings (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 120),
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes >= 15 and duration_minutes <= 720),
  location text check (location is null or char_length(location) <= 200),
  meeting_url text check (meeting_url is null or char_length(meeting_url) <= 500),
  notes text check (notes is null or char_length(notes) <= 600),
  recurrence text not null default 'none' check (recurrence in ('none', 'weekly', 'biweekly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_circle_gatherings_circle_starts
  on public.circle_gatherings (circle_id, starts_at desc);

alter table public.circle_gatherings enable row level security;

drop policy if exists "Circle members can view gatherings" on public.circle_gatherings;
create policy "Circle members can view gatherings"
  on public.circle_gatherings for select
  to authenticated
  using (public.is_circle_member(circle_id));

drop policy if exists "Circle members can create gatherings" on public.circle_gatherings;
create policy "Circle members can create gatherings"
  on public.circle_gatherings for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.is_circle_member(circle_id)
  );

drop policy if exists "Circle members can update gatherings" on public.circle_gatherings;
create policy "Circle members can update gatherings"
  on public.circle_gatherings for update
  to authenticated
  using (public.is_circle_member(circle_id))
  with check (public.is_circle_member(circle_id));

drop policy if exists "Circle members can delete gatherings" on public.circle_gatherings;
create policy "Circle members can delete gatherings"
  on public.circle_gatherings for delete
  to authenticated
  using (public.is_circle_member(circle_id));

create table if not exists public.circle_gathering_rsvps (
  gathering_id uuid not null references public.circle_gatherings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('going', 'maybe', 'cant_make_it')),
  updated_at timestamptz not null default now(),
  primary key (gathering_id, user_id)
);

create index if not exists idx_circle_gathering_rsvps_gathering
  on public.circle_gathering_rsvps (gathering_id);

alter table public.circle_gathering_rsvps enable row level security;

drop policy if exists "Circle members can view gathering rsvps" on public.circle_gathering_rsvps;
create policy "Circle members can view gathering rsvps"
  on public.circle_gathering_rsvps for select
  to authenticated
  using (
    exists (
      select 1
      from public.circle_gatherings g
      where g.id = gathering_id
        and public.is_circle_member(g.circle_id)
    )
  );

drop policy if exists "Circle members can insert own gathering rsvp" on public.circle_gathering_rsvps;
create policy "Circle members can insert own gathering rsvp"
  on public.circle_gathering_rsvps for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.circle_gatherings g
      where g.id = gathering_id
        and public.is_circle_member(g.circle_id)
    )
  );

drop policy if exists "Circle members can update own gathering rsvp" on public.circle_gathering_rsvps;
create policy "Circle members can update own gathering rsvp"
  on public.circle_gathering_rsvps for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.circle_gatherings g
      where g.id = gathering_id
        and public.is_circle_member(g.circle_id)
    )
  );

drop policy if exists "Circle members can delete own gathering rsvp" on public.circle_gathering_rsvps;
create policy "Circle members can delete own gathering rsvp"
  on public.circle_gathering_rsvps for delete
  to authenticated
  using (user_id = auth.uid());
