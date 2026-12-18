-- Migration 024: Enable REPLICA IDENTITY FULL for Realtime filtered DELETEs
-- Without REPLICA IDENTITY FULL, Postgres only emits the primary key (`id`) in
-- `old_record` on DELETE, causing Supabase Realtime subscriptions filtered by
-- `circle_id` or `friendship_id` to silently drop all DELETE events.

ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.circle_docs REPLICA IDENTITY FULL;
