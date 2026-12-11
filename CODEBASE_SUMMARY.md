# Bible Community (Selah) — Codebase Summary

> Updated from `staging` on December 11, 2026.

## 1. Project Overview & Core Philosophy

**Bible Community (Selah)** is a private, grace-centered Bible reading and small-group fellowship PWA. As outlined in [`PROJECT_CHARTER.md`](./PROJECT_CHARTER.md) and [`README.md`](./README.md), it is built around four guiding principles:

- **Grace over Guilt:** No resetting streaks, timers, or pressure metrics; missed days never erase cumulative chapter counts, Sabbath rest days are honored, and users can pause ("Rest from plans") anytime.
- **True Intimacy:** Strictly invite-only Circles capped at 12 members (no public feeds, global leaderboards, or vanity counters).
- **Physical–Digital Harmony:** Check off chapters read in a physical paper Bible and upload photos of handwritten study journal pages (with optional client-side OCR for searchability).
- **Gentle Fellowship:** Private 1-on-1 DMs, verse-anchored reflections, shared prayer boards with timeline updates, collaborative study docs, next-gathering RSVPs + `.ics` export, optional `leader` badges, and "Gentle Ring" nudges with a 10-minute cooldown.

---

## 2. Tech Stack & Configuration

- **Framework:** Next.js `16.4.6` (App Router + Turbopack CSS loader) with React `19.3.0` and TypeScript `^5` ([`package.json`](./package.json), [`next.config.ts`](./next.config.ts), [`tsconfig.json`](./tsconfig.json)).
- **Styling & Typography:** Tailwind CSS v4 (`@tailwindcss/turbopack` `4.3.3`), Google Fonts `Inter` (`--font-sans`) and `Newsreader` (`--font-serif` / `.font-editorial`), and `lucide-react` icons ([`src/app/layout.tsx`](./src/app/layout.tsx), [`src/app/globals.css`](./src/app/globals.css)). Warm paper light palette (`#FAF9F6`) and harmonized dark mode (`.dark` `#141413`) with Light / Dark / System live sync.
- **Backend, Auth & Realtime:** Supabase (`@supabase/supabase-js` `^2.119.0`, `@supabase/ssr` `^0.12.7`) for PostgreSQL, Row-Level Security (RLS), Auth (email/password + password recovery), Storage buckets, and Postgres Changes Realtime subscriptions.
- **Rich Text Collaborative Docs:** TipTap v3 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-task-list`, `@tiptap/extension-task-item`).
- **Client-Side OCR:** `tesseract.js` (`^7.0.0`) for extracting searchable text from uploaded handwritten notebook photos in the browser.
- **Web Push Notifications:** `web-push` (`^4.0.0`) on the server with VAPID keys and a service worker at [`public/sw.js`](./public/sw.js).
- **External Bible Text APIs:** Primary fetch from `https://bible.helloao.org/api/...` with automatic fallback to `https://bible-api.com/...` ([`src/lib/bible/bible-api.ts`](./src/lib/bible/bible-api.ts)).
- **Session Proxy, Testing & Deployment:** Next.js 16 session refresh proxy in [`src/proxy.ts`](./src/proxy.ts) calling `updateSession` ([`src/lib/supabase/middleware.ts`](./src/lib/supabase/middleware.ts)); Vitest v4 (`npm test`, 22 test files / 146 unit & route tests); Vercel auto-deployments enabled for both `main` and `staging` in [`vercel.json`](./vercel.json).

---

## 3. Application Routes & File Map

### App Router Pages & API Routes
| Route | File | Access | Purpose |
| --- | --- | --- | --- |
| `/` | [`src/app/page.tsx`](./src/app/page.tsx) | Public / Enhanced when signed in | **Daily Home Snapshot** (`HomeClient`): combined Personal + Circle reading carousel, circular plan progress ring, per-source Physical Bible checkoff, Plan Completed / Resting / Sabbath Rest cards, and real-time updates feed. |
| `/today` | [`src/app/today/page.tsx`](./src/app/today/page.tsx) | Redirect | Server redirect to `/`. |
| `/login` | [`src/app/login/page.tsx`](./src/app/login/page.tsx) | Public | Email/password Sign In, Sign Up, and password reset request. |
| `/reset-password` | [`src/app/reset-password/page.tsx`](./src/app/reset-password/page.tsx) | Auth recovery | Password update flow after `/auth/callback`. |
| `/auth/callback` | [`src/app/auth/callback/route.ts`](./src/app/auth/callback/route.ts) | `GET` Route Handler | Exchanges Supabase auth code / OTP token hash and redirects safely. |
| `/onboarding` | [`src/app/onboarding/page.tsx`](./src/app/onboarding/page.tsx) | Client auth | First-run `OnboardingWizard` (profile, reading plan, circle/friends, push reminders). |
| `/reader` | [`src/app/reader/page.tsx`](./src/app/reader/page.tsx) | Public / Enhanced when signed in | Distraction-free Scripture reader (`?book=...&chapter=...&verse=...`), highlights, bookmarks, share/copy tray, and verse-anchored reflections. |
| `/plans` | [`src/app/plans/page.tsx`](./src/app/plans/page.tsx) | Client auth redirect | Active plan progress, `NewPlanFlow` wizard, saved plans, Sabbath rest days, restart/rest controls, Circle plan sync, and completed plan history. |
| `/journey` | [`src/app/journey/page.tsx`](./src/app/journey/page.tsx) | Client auth redirect | Private **Waystone Trail**, searchable **Notes** view, and **Saved** highlights/bookmarks (`?tab=trail\|notes\|saved`). |
| `/social` | [`src/app/social/page.tsx`](./src/app/social/page.tsx) | Server auth redirect | **Social Hub** (`SocialHub`): Circles list, create/join Circle drawers, Friends list, friend-code requests, and DM shortcuts. |
| `/circle` | [`src/app/circle/page.tsx`](./src/app/circle/page.tsx) | Redirect | Redirects to `/social`. |
| `/circles/[id]` | [`src/app/circles/[id]/page.tsx`](./src/app/circles/[id]/page.tsx) | Server auth redirect | **Circle Workspace** (`CircleWorkspace`) with Home (`CircleHomeView` + `NextGatheringCard`), Group Chat (`ChatThread`), Prayer (`CirclePrayerSection`), and Docs (`CircleDocsView`). |
| `/circles/[id]/settings` | [`src/app/circles/[id]/settings/page.tsx`](./src/app/circles/[id]/settings/page.tsx) | Server auth redirect | **Circle Settings** (`CircleSettingsView`) for avatar, rename, invite code, shared reading plan, member management, and `leave_circle`. |
| `/dm/[friendshipId]` | [`src/app/dm/[friendshipId]/page.tsx`](./src/app/dm/[friendshipId]/page.tsx) | Server auth redirect | Private 1-on-1 DM room (`FriendDmRoom` + `ChatThread`). |
| `/members/[id]` | [`src/app/members/[id]/page.tsx`](./src/app/members/[id]/page.tsx) | Server auth redirect | Member profile (`MemberProfileView`): shared circles, friend actions, Ring button, active prayers, and 72h reflections. |
| `/settings` | [`src/app/settings/page.tsx`](./src/app/settings/page.tsx) | Client auth redirect | Profile photo & display name, Light/Dark/System theme selector, Web Push toggle, and Sign Out (with device push cleanup). |
| `/manifest.webmanifest` | [`src/app/manifest.ts`](./src/app/manifest.ts) | Public | Dynamic PWA Web App Manifest. |
| `/api/notifications/push` | [`src/app/api/notifications/push/route.ts`](./src/app/api/notifications/push/route.ts) | Authenticated `POST` | Sends Web Push for DMs, Circle messages, replies, prayer requests, and prayer updates, and prunes 404/410 stale endpoints. |
| `/api/rings/notify` | [`src/app/api/rings/notify/route.ts`](./src/app/api/rings/notify/route.ts) | Authenticated `POST` | Sends Web Push payloads for Gentle Rings and prunes stale endpoints. |

---

## 4. Data Storage Structure

### Supabase PostgreSQL Schema
Defined across ordered migrations [`001`](./supabase/migrations/001_initial_schema.sql) – [`022`](./supabase/migrations/022_notification_privacy_and_indexes.sql) and typed in [`src/lib/types/database.ts`](./src/lib/types/database.ts).

| Table | Purpose & Key Columns | RLS, Triggers & Realtime |
| --- | --- | --- |
| `profiles` | `id` (PK → `auth.users`), `display_name`, `avatar_url`, `friend_code`, `active_plan_id`, `plan_resting`, `onboarding_completed` | Readable by authenticated users; self-insert/update. Auto-populated by `handle_new_user()`. |
| `circles` | `id`, `name`, `invite_code` (unique), `created_by`, `max_members` (2–12), `avatar_url`, `shared_plan_id` | Viewable/updatable by members (`is_circle_member`); `created_by` guarded by `BEFORE UPDATE` trigger (`021`); delete restricted to admins. |
| `circle_members` | Composite PK `(circle_id, user_id)`, `role` (`'member' \| 'leader'`), `joined_at` | INSERT restricted to circle creator on creation (all other joins via `join_circle_by_code` with `FOR UPDATE`); UPDATE restricted to active admins (`021`). |
| `friendships` | `id`, `requester_id`, `addressee_id`, `status` (`'pending' \| 'accepted'`) | Viewable by participants; INSERT requires `status = 'pending'` (`021`); addressee accepts via UPDATE. **Realtime enabled.** |
| `reading_progress` | `id`, `user_id`, `book`, `chapter`, `read_in_physical_bible`, `completed_at` | **Strictly private** (`auth.uid() = user_id`) lifetime chapter history. |
| `plan_chapter_progress` | `user_id`, `plan_key`, `book`, `chapter`, `completed_at` | **Strictly private** per-plan progress (`preset:*`, `custom:*`, `circle:*`). |
| `plan_completions` | `id`, `user_id`, `plan_key`, `plan_title`, `total_chapters`, `completed_at` | **Strictly private** archive of completed plans. |
| `custom_schedules` | `id`, `user_id`, `title`, `rest_days`, `schedule_items` (`jsonb`), `is_active` | **Strictly private** (`auth.uid() = user_id`). |
| `verse_highlights` / `verse_bookmarks` | `user_id`, `book`, `chapter`, `verse` / `verse_start`–`verse_end`, `color` | **Strictly private** (`auth.uid() = user_id`). |
| `verse_notes` | `id`, `user_id`, `book`, `chapter`, `verse_start`, `verse_end`, `content`, `visibility`, `target_circle_ids` | Owner or targeted friends/circle members within 72h; INSERT/UPDATE verifies membership in `target_circle_ids` (`021`). |
| `messages` | `id`, `circle_id`, `friendship_id`, `sender_id`, `recipient_id`, `parent_id`, `prayer_request_id`, `content`, `image_url`, `ocr_text` | Circle members or DM participants; scope columns immutable on UPDATE (`021`). **Realtime enabled.** |
| `prayer_requests` / `prayer_responses` / `prayer_updates` | Circle prayer cards (`expires_at`, `is_answered`), "Praying for you" taps, and timeline updates | Scoped to circle members; `prayer_requests` scope immutable on UPDATE (`021`). **Realtime enabled.** |
| `circle_docs` | `id`, `circle_id`, `title`, `content` (HTML), `updated_by`, `updated_at` | Full CRUD for circle members with optimistic-concurrency conflict handling. **Realtime enabled.** |
| `circle_gatherings` / `circle_gathering_rsvps` | Next Gathering title, `starts_at`, `duration_minutes`, `location`, `meeting_url`, `recurrence`, and RSVPs (`going`, `maybe`, `cant_make_it`) | Scoped to circle members (`019`). |
| `rings` | `id`, `circle_id`, `sender_id`, `recipient_id`, `message`, `created_at` | `enforce_ring_cooldown` trigger enforces 10-minute cooldown. **Realtime enabled.** |
| `notifications` / `user_read_states` | Granular in-app notifications and per-scope read cursors | Strictly private to `user_id`; notification triggers verify active membership (`020`, `022`). **Realtime enabled.** |
| `push_subscriptions` | `id`, `user_id`, `endpoint` (unique), `p256dh`, `auth` | Strictly private to `user_id`; reassigned safely via `claim_push_subscription` RPC (`020`, `022`). |

### Supabase Storage Buckets
- `notebook-uploads` — **Private** bucket (signed URLs only; folder-scoped `{userId}/...` writes, `008`).
- `avatars` — User profile avatars (public read; folder-scoped `{userId}/...` writes).
- `circle-avatars` — Circle group avatars (public read; circle member writes).

### Browser Storage (`localStorage` / `sessionStorage`)
- `localStorage` (guarded via `src/lib/storage/safe-storage.ts` & theme helpers): `theme_preference`, `selected_reading_plan`, `active_circle_id`, `selah_bible_translation`, `bible-community-chat-text-scale`, and per-circle/DM `last_read` fallback cursors.
- `sessionStorage`: `bible_v3_<translation>_<book>_<chapter>` chapter text cache.
