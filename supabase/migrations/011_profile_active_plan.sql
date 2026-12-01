-- 011: Sync active preset reading plan on profiles across devices

alter table public.profiles
  add column if not exists active_plan_id text
  check (active_plan_id in ('nt-90', 'gospels-psalms'));
