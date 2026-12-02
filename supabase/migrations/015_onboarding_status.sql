-- 015: Track first-time user onboarding completion and grandfather existing users

alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz null;

update public.profiles
set onboarding_completed_at = now()
where onboarding_completed_at is null;
