# Changelog

All notable changes to **Bible Community (Selah)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and all releases adhere to [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

---

## [1.6.0] — 2026-12-29

### Added
- **Licensed Bible Translations — ESV, NIV, NASB 2020 & NASB 1995 (`#230`, PR `#231`):** Added server-only `/api/bible/chapter` proxy supporting Crossway's ESV API (`ESV_API_KEY`) and YouVersion Platform (`YVP_APP_KEY`) with normalized passage parsers (`licensed-providers.ts`), publisher copyright attributions, and compliant caching rules (memory-only max 5 chapters for ESV honoring Crossway's 500-verse cap; 30-day IndexedDB TTL for NIV/NASB; permanent offline cache for open-licensed translations).
- **Live-Preview `Aa` Reading Appearance Sheet (`#230`, PR `#231`):** Added a compact **`Aa`** button in the `/reader` utility bar opening an unblurred bottom sheet so Scripture updates live above it as you adjust **Text Size** (`80%`–`150%` with 1-tap `Reset`), **Line Spacing** (`Compact · Cozy · Airy`), and **5 Reading Fonts** (`Newsreader`, `Inter`, `Georgia`, `System`, `Typewriter`) on a clean single horizontal row.
- **Alphabetical Version Search & Graceful KJV Fallback (`#230`, PR `#231`):** Added a search bar to the Reader's Bible Version picker (listing all 13 versions alphabetically without category headers) and a calm error card with **Retry** and **Read in KJV** buttons when an upstream translation is unavailable.

### Changed
- **Removed Pinch-to-Zoom in `/reader` (`#230`, PR `#231`):** Replaced accidental mobile pinch-to-zoom text scaling with the explicit **Text Size** stepper inside the **`Aa`** Reading Appearance sheet.

---

## [1.5.0] — 2026-12-28

### Added
- **Pinned "Verse of the Week" (`#212`, PR `#227`, Migration `026`):** Added `circle_weekly_anchors` and `PinnedVerseCard` on Circle Home so any Circle member can pin, edit, or unpin a shared Scripture verse/range with an optional context note, switch Bible translations inline right on the card (or in the Pin/Edit modal), and jump straight into `/reader` via **Read in Context →**.
- **Stones of Remembrance (`#213`, PR `#227`, Migration `026`):** Added a dedicated **Stones** tab (`Home · Chat · Prayer · Docs · Stones · Settings`) with a **Whisper Tiles** colored-block mosaic combining Answered Prayers (with full chronological prayer-update chains inside the floating memory bubble), standalone Praise/Testimony stones (`circle_remembrance_stones`), and auto-recorded Finished Book milestones from the Circle's calendar-synced reading plan.
- **Enhanced Next Gathering (`#215`, PR `#227`, Migration `026`):** Added optional linked **Scripture Passage** (1-tap open in `/reader`) and **Study Doc** (1-tap open Circle Docs) on gatherings, plus a gentle **Post-Gathering Prompt** after a meetup ends to capture a Prayer Request, add a Stone of Remembrance, or schedule the next gathering.
- **Concluded Prayer Check-In (`#213`, PR `#227`):** Added a calm, author-only **Prayer Check-In** card + praise-note popup on Circle Home and the Prayer tab when a timed prayer concludes—offering 1-tap **Share Praise & Add Stone**, **Keep Open (+7d)**, or **Dismiss**.

### Changed
- **Prayer Board Revamp (`#213`, PR `#227`):** Defaulted new prayer requests to **2 weeks** (`14d`), replaced the redundant **Past & Answered** drawer with a collapsed **Concluded** drawer (unanswered timed-out prayers only) + a 1-tap **Stones of Remembrance** link for answered prayers, and streamlined prayer cards by removing the repetitive `"Prayer Request"` badge and self-pray button.

---

## [1.4.2] — 2026-12-28

### Fixed
- **Calendar-Synced Circle Plans (`#223`, PR `#224`, Migration `025`):** Added `shared_plan_start_date` to `public.circles` (backfilling active Circle plans to `CURRENT_DATE`) and switched Circle Plans to advance together by calendar date while Personal Plans stay self-paced—missed days are gently skipped without backlog, checked-off chapters stay marked as read all day until tomorrow, and Circle Plans end on schedule for everyone.
- **Circle Plan Start Date & Multi-Passage Card Polish (`#223`, PR `#224`):** Added a **Shared Start Date** picker (defaulting to today; supports past, today, or future dates) with **Save** and **Discard** buttons in Circle Settings, surfaced schedule status on `/plans`, and grouped multi-book reading days (such as *Gospels + Psalms*) into clean, individually tappable passage rows on Circle Home instead of a cross-book dash.
- **Circle Navigation Header Cleanup (`#223`, PR `#224`):** Moved **Settings** into the Circle underline tab bar (`Home · Chat · Prayer · Docs · Settings`) to remove the duplicate settings gear icon next to `ThemeSettingsCluster`.

---

## [1.4.1] — 2026-12-21

### Fixed
- **Mobile Reader Header Layout (PR `#220`):** Reorganized `/reader` header controls into two non-wrapping rows — moving Translation (`BSB`), Bookmarks, and Audio Bible triggers into the top utility bar alongside `ThemeSettingsCluster` and giving the `Prev / Book / Chapter / Next` capsule its own centered, truncation-safe row — and removed the redundant chapter subtitle line so controls fit cleanly on a single line across narrow mobile (`360×800`), standard mobile (`390×844`), and desktop viewports.

---

## [1.4.0] — 2026-12-21

### Added
- **"Borrowed Bible" Fellowship Margins (`#211`, PR `#217`):** Surfaced shared reflections from accepted Friends and Circle members directly inside `/reader` (reusing existing `verse_notes` RLS policies with zero DB migration) — includes a Chapter Header Pill with overlapping author avatars, a persisted visual **`Show notes`** toggle switch for distraction-free solo reading, a slide-up **Chapter Fellowship Sheet** with `All` / `Friends` / `Circle` source filters and tap-to-jump, warm ochre overlapping `<Avatar />` pills on annotated verses/ranges, and an upgraded `VerseNotesDrawer` with author avatars, `/members/[id]` profile links, Personal (sage) vs. Fellowship (warm ochre) accents, and backdrop/`Escape` dismissal.
- **Structured Living Documentation System (PR `#216`):** Established `docs/` as the single source of truth with [`docs/README.md`](./docs/README.md), living [`docs/overview.md`](./docs/overview.md) and [`docs/getting-started.md`](./docs/getting-started.md), dated beta snapshots in `docs/testing/`, archived artifacts in `docs/archive/`, and hybrid PR + release-gate doc guardrails across `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md`, and `AGENTS.md`.

### Changed
- **Default Reflection Visibility (`#211`, PR `#217`):** New verse reflections in `VerseNotesDrawer` now default to **All Friends** (while keeping one-tap switching to **Only Me** or specific **Circles**).

---

## [1.3.1] — 2026-12-18

### Fixed
- **Audio Bible Player Navigation:** Scoped `AudioBibleMiniPlayer` strictly to `/reader` and automatically stopped/closed playback when switching to another tab (e.g. Home, Social, Journey, Plans).
- **Circle Docs & Realtime (`024`, PR `#206`):** Serialized concurrent `flushPendingSave` calls per doc to eliminate false self-conflicts, surfaced an error banner when editing a remotely deleted doc so users aren't trapped, detected concurrent remote title-only edits, and enabled `REPLICA IDENTITY FULL` on `public.messages` and `public.circle_docs` so Realtime filtered `DELETE` events propagate reliably.
- **Chat, DMs & Settings (PR `#206`):** Rendered attached photos inside Topic Thread and Prayer Request cards in `ChatThread`, switched pagination merge to a functional `setMessages` updater, reset `FriendDmRoom` state when `friendshipId` changes, and cleared the avatar file input on `settings/page`.
- **Home, Plans & Journey (PR `#207`):** Respected `source` (`personal` vs `circle`) when unchecking a chapter on Home, prevented concurrent multi-slide toggle & plan-switch races, preserved existing `completed_at` timestamps on "Keep finished chapters" (`ignoreDuplicates: true`), scoped completion lookups to the active plan sequence, checked Supabase `{ error }` before success toasts, fixed `/journey?tab=notes|saved` SSR hydration mismatch, and wrapped `loadJourney()` in `try/catch/finally`.
- **Member Profiles, Prayer, Circle Settings, Reader Drawers & Auth (PR `#208`):** Fixed `PostgrestError` misreporting in `MemberProfileView` Ring errors & refreshed profile state on friend accept; moved `leave_circle` RPC before avatar storage deletion in `CircleSettingsView`; guarded `VerseNotesDrawer` chat cross-post push triggers on insert success; added request-ID guards, custom end-date validation, local `min` date, and praise-note error handling in `CirclePrayerSection`; fixed infinite image spinner in `ThreadDrawer`; and cleaned up redirect timer/double-submit in `reset-password/page`.

---

## [1.3.0] — 2026-12-17

### Added
- **Persistent Audio Bible Player (`#29`):** Added a persistent Audio Bible engine (`AudioBibleProvider` in `layout.tsx`) with a warm-minimalist floating mini-player (`AudioBibleMiniPlayer`), HelloAO BSB narrator switching (*Barry Hays*, *Bob Souer*, *David*), playback speed controls (`0.75x`–`2x`), scrub bar, `-15s`/`+15s` skip, chapter auto-advance synced with `/reader`, and Media Session API OS lock-screen/Bluetooth controls (`#195`).
- **Offline Scripture Caching & Attribution (`#103`):** Added persistent IndexedDB chapter caching (`src/lib/bible/chapter-cache.ts`) with `sessionStorage`/memory fallback, offline cache counter & clear control in `ReaderSelectorSheet`, quiet next-chapter prefetching, offline-friendly error messaging, and official license/attribution footers in `/reader` (`#194`).
- **5 New Open-Licensed Bible Versions (`#129`):** Expanded the Reader from 4 to 9 full 66-book translations via HelloAO — added **NET**, **FBV**, **LEB**, **LSV**, and **YLT** alongside **BSB**, **WEB**, **KJV**, and **ASV**, grouped cleanly under *Modern Readable*, *Literal Study*, and *Classic* (`#194`).

### Changed
- **Shared `<Avatar />` Component (`#68`):** Extracted reusable `src/components/ui/Avatar.tsx` and replaced duplicated avatar rendering across `ChatThread`, `CircleWorkspace`, `SocialHub`, `MemberProfileView`, `settings/page`, and `CircleSettingsView` (`#196`).
- **Dependencies & Dependabot Groups:** Upgraded Next.js (`16.5.1`), React/React DOM (`19.3.1`), and TipTap (`3.35.2`) together and added package groups (`nextjs`, `react`, `tiptap`, `supabase`, `tailwindcss`) in `.github/dependabot.yml` (`#193`).

### Fixed
- **Audio Mini-Player Bottom Offset:** Elevated `AudioBibleMiniPlayer` (`bottom-[5.75rem]`) and `/reader` plan completion pill (`bottom-[14.25rem]`) cleanly above the persistent Primary Bottom Navigation across mobile (`390×844`) and tablet/desktop viewports.

---

## [1.2.0] — 2026-12-12

### Added
- **Unified Plan-Switching Confirmation (`SwitchPlanModal`):** Prompt users across all `/plans` and Circle Settings plan-switch/creation flows when finished chapters overlap with the target plan, letting them choose **Keep finished chapters** or **Start fresh (0%)** while preserving lifetime history (`#181`, `#182`).

### Changed
- **Plan-Specific Journey & Reader Completion:** Updated `/journey` waystone node coloring (Movements, Books, Chapters) and chapter modal toggle (**"Mark Read in Plan"** / **"Read in Plan"**) to reflect the current personal plan; hid the `/reader` floating completion pill for chapters outside active plans and unified its copy to **"Mark Read in Plan"** / **"Read in Plan"** (`#185`, `#186`, `#187`).
- Rewrote `README.md` using a structured 15-section format, added `CONTRIBUTING.md` and `CHANGELOG.md`, and removed redundant legacy docs (`CODEBASE_SUMMARY.md`, `PROJECT_CHARTER.md`) (`#178`, `#179`, `#180`).

### Security
- **RLS & RPC Hardening (`021`, `023`):** Restricted `circle_members` INSERT to circle creators on creation (all other joins via `join_circle_by_code` with `FOR UPDATE` row lock) and UPDATE to active admins; guarded `circles.created_by` with a `BEFORE UPDATE` trigger; required admin privileges in `leave_circle` when assigning a successor; required `status = 'pending'` on `friendships` INSERT; enforced circle membership on `verse_notes.target_circle_ids` and scope immutability on `messages` and `prayer_requests`; dropped missed legacy permissive policies (`023_drop_legacy_rls_policies.sql`) and aligned `leave_circle` TypeScript return types (`#174`, `#183`).
- **Notification Privacy & Push Hygiene (`020`, `022`):** Restricted prayer update, thread reply, and prayer tap notification triggers to active circle members / accepted friends and same-circle `parent_id`; excluded self in `get_ring_push_subscriptions`; added `claim_push_subscription` RPC and 6 hot-path DB indexes (`#167`, `#174`).
- **Sign-Out Push Cleanup:** Fixed runtime `TypeError` where `.catch()` was called on Supabase's `PostgrestFilterBuilder` (`PromiseLike`), ensuring `push_subscriptions` deletion and browser `PushSubscription.unsubscribe()` reliably execute on sign-out (`#167`, `#174`).

### Fixed
- **Reading Plan Lifecycle & Sync:** Fixed Home `togglePhysicalBible` per-source toggling and Undo symmetry across overlapping Personal + Circle plans, Reader multi-circle shared-plan resolution, duplicate `plan_completions` prevention (including final-chapter toggle off/on), `loadChapterMetadata` race guard, Journey `plan_chapter_progress` sync, custom Circle plan `plan_resting` reset, 6-day Sabbath cap, and empty `verses: []` fallback rejection (`#168`, `#175`, `#184`).
- **Circle Docs, Gatherings, Chat & Profiles:** Fixed Next Gathering query missing soonest upcoming event when >5 future gatherings exist, DST wall-clock drift in recurring gatherings, Circle Docs in-flight auto-save race, "Leave without saving" stale state, editor delete confirmation & autosave error recovery, `CircleWorkspace` Realtime reconnects on tab switch, Chat error strip wiping drafts, failed image infinite spinner, `VerseNotesDrawer` `friends_and_circles` toggle & dynamic `Through v.` quote, and expired prayers / Ring cooldown button on `MemberProfileView` (`#176`, `#184`).
- **Dark Mode, iOS Safe-Area & PWA:** Added missing dark-mode hover/contrast/error-banner rules, live OS `"system"` theme listener, `env(safe-area-inset-bottom)` padding for Circle Chat and Friend DMs, `sw.js` `navigate()` and `focus()` → `openWindow()` fallbacks, `middleware.ts` `try/catch`, `proxy.ts` exclusions for `sw.js`/`manifest`, Journey `&verse=` / `?tab=saved` deep links, and safe `localStorage` helpers (`#169`, `#174`, `#177`, `#183`).

---

## [1.1.0] — 2026-12-11

### Added
- **Circle Home Dashboard & Next Gathering (`019`):** Circle Home overview with Next Gathering scheduling, RSVP toggles (`Going` / `Maybe` / `Can't make it`), and RFC 5545 `.ics` calendar export (`#159`, `#161`).
- **Reading Plan Lifecycle (`018`):** Per-plan progress tracking (`plan_chapter_progress`), completed plan archive (`plan_completions`), restart/rest states (`plan_resting`), and optional seeding from lifetime history (`#160`).
- **Reader Highlights, Bookmarks & Share (`017`):** Multi-verse selection action tray, color highlights, bookmarks sheet, copy/share formatting, and `friends_and_circles` reflection visibility (`#154`).
- **Journey Upgrades:** Direct chapter read-toggle on the Waystone Trail, plus dedicated Notes and Saved views (`#152`).
- **Error Boundaries & Reliability:** Next.js route and global error boundaries (`error.tsx`, `global-error.tsx`), VAPID subject normalization, and Dependabot targeting `staging` (`#145`, `#151`, `#155`, `#158`).

---

## [1.0.0] — 2026-11-20

### Added
- Initial release of **Bible Community (Selah)**: distraction-free Scripture Reader (BSB, WEB, KJV, ASV), preset & custom reading plans with Sabbath rest days, private Journey & milestones, invite-only Circles (max 12) with Realtime group chat, threaded replies, Prayer Board, collaborative TipTap Docs, handwritten notebook photo OCR (`tesseract.js`), 1-on-1 Friend DMs, Gentle Rings with Web Push notifications, Onboarding wizard, and Light/Dark warm paper themes.

[Unreleased]: https://github.com/YangAaronJr/bible-community/compare/v1.6.0...staging
[1.6.0]: https://github.com/YangAaronJr/bible-community/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/YangAaronJr/bible-community/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/YangAaronJr/bible-community/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/YangAaronJr/bible-community/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/YangAaronJr/bible-community/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/YangAaronJr/bible-community/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/YangAaronJr/bible-community/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/YangAaronJr/bible-community/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/YangAaronJr/bible-community/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/YangAaronJr/bible-community/releases/tag/v1.0.0
