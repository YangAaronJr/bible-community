-- ============================================================================
-- Migration 025: Calendar-Synced Circle Reading Plans (#223)
--   1. Add shared_plan_start_date (DATE) to public.circles so Circle Plans
--      advance on a shared calendar schedule for all members.
--   2. Backfill existing circles that already have a shared_plan_id to
--      CURRENT_DATE so they advance day-by-day going forward.
-- ============================================================================

alter table public.circles
  add column if not exists shared_plan_start_date date;

update public.circles
  set shared_plan_start_date = current_date
  where shared_plan_id is not null
    and shared_plan_start_date is null;
