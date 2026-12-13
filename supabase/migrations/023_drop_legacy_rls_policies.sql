-- ============================================================================
-- Migration 023: Drop legacy permissive RLS policies missed by Migration 021
--   PostgreSQL ORs permissive policies on the same table and command.
--   Migration 021 used mismatched policy names in DROP POLICY IF EXISTS for
--   verse_notes (INSERT/UPDATE) and messages (UPDATE), leaving the original
--   broad policies active alongside the hardened policies.
-- ============================================================================

-- 1. verse_notes: drop legacy INSERT policy from 006 and UPDATE policy from 001
drop policy if exists "Verse notes insertable by owner" on public.verse_notes;
drop policy if exists "Users can update their own verse notes" on public.verse_notes;

-- 2. messages: drop legacy UPDATE policy from 001
drop policy if exists "Users can update their own messages" on public.messages;
