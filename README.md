<div align="center">
  <h1>Bible Community (Selah)</h1>
  <p><strong>A private, grace-centered Bible reading and small-group fellowship PWA.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3FCF8E?logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  </p>

  <!-- TODO: Replace with a real screenshot or light/dark preview banner once captured -->
  <!-- <img src="public/screenshots/preview.png" alt="Selah Home, Reader, and Circle views" width="760" /> -->
</div>

---

## Table of Contents

1. [About](#about)
2. [Features](#features)
3. [Tech Stack](#tech-stack)
4. [Architecture](#architecture)
5. [Project Structure](#project-structure)
6. [Getting Started](#getting-started)
7. [Configuration](#configuration)
8. [Security](#security)
9. [How to Contribute](#how-to-contribute)
10. [What's Next](#whats-next)
11. [License](#license)
12. [Acknowledgements](#acknowledgements)
13. [Author](#author)

---

## About

**Bible Community (Selah)** is built to serve the younger generation of Christians as a quiet, distraction-free space for daily Scripture reading, honest questions, and small-group fellowship.

Most modern reading apps optimize for engagement using resetting streaks, timers, and public leaderboards. Selah takes the opposite approach—centered on believers *"encouraging one another"* (1 Thessalonians 5:11), *"running the race"* (Hebrews 12:1–2), and remembering that a walk with Christ is meant to *"begin by the Spirit, and finish by the Spirit"* (Galatians 3:3).

### Core Guiding Principles

- **Grace over Guilt:** No resetting streaks, timers, or pressure metrics. Missed days never erase cumulative progress, Sabbath rest days are explicitly honored, and users can pause ("Rest from plans") at any time.
- **True Intimacy:** Strictly invite-only Circles capped at 12 members—no public feeds, global leaderboards, or vanity counters.
- **Physical–Digital Harmony:** Log chapters read in a physical paper Bible alongside in-app reading, and upload photos of handwritten study notes with optional in-browser OCR searchability.
- **Gentle Fellowship:** Private 1-on-1 DMs, verse-anchored reflections, shared prayer boards, collaborative study documents, next-gathering RSVPs, and quiet encouragement nudges ("Rings") with a 10-minute cooldown.

> **A Note on Local Fellowship:** Selah is designed to strengthen daily discipleship and small-group bonds—not to replace gathering in person with a local church body (Hebrews 10:25).

---

## Features

| Area | Capabilities |
| --- | --- |
| **Daily Home Snapshot** | Combined Personal + Circle daily reading carousel, circular plan progress ring, one-tap Physical Bible checkoff, plan completion/resting cards, and a real-time updates feed. |
| **Scripture Reader** | Distraction-free reading across **13 translations** (**ESV**, **NIV**, **NASB 2020**, **NASB 1995**, **BSB**, **WEB**, **NET**, **FBV**, **LEB**, **LSV**, **KJV**, **ASV**, **YLT**) via Crossway ESV API, YouVersion Platform, and HelloAO (with `bible-api.com` fallback & graceful KJV fallback), publisher-compliant caching + attribution, persistent **Audio Bible Player** (BSB & KJV narrators, `0.75x`–`2x` speed, auto-advance & Media Session controls), multi-verse selection tray, color highlights, bookmarks, copy/share, customizable reading typography (`Aa` font, text size & line spacing), verse-anchored reflections (`private`, `friends`, `circles`, or `friends_and_circles`), and **"Borrowed Bible" Fellowship Margins** (toggleable chapter fellowship sheet, source filtering, and warm overlapping avatar indicators). |
| **Reading Plan Lifecycle** | Self-paced personal plans (*New Testament in 90 Days*, *Gospels + Psalms*, or custom book/pace builders) alongside calendar-synced Circle Plans (`shared_plan_start_date`) so groups stay on the same passage each day without missed-day backlog, Sabbath rest days, per-plan progress tracking (`plan_chapter_progress`), restart/rest states, optional seeding from lifetime history, and completed plan archives. |
| **Private Journey** | Strictly private cumulative stats, a 66-book **Waystone Trail**, inline chapter notes, searchable Notes view, and Saved highlights/bookmarks tab. |
| **Small-Group Circles** | Invite-only groups (max 12) with Circle Home dashboard, pinned **Verse of the Week**, **Next Gathering** card (RSVP, RFC 5545 `.ics` export, linked Scripture passage & Circle Doc, and gentle post-gathering prompt), **Stones of Remembrance** mosaic (answered prayers, praise/testimony stones & finished-book milestones), real-time Group Chat with threaded replies, Prayer Board with timeline updates, collaborative TipTap Docs with conflict resolution, and handwritten notebook photo OCR (`tesseract.js`). |
| **Friends, DMs & Push** | Friend-code connections, private 1-on-1 DMs, Member Profiles, Gentle Rings (10-minute DB-enforced cooldown), and Web Push notifications via Service Worker (`public/sw.js`). |
| **PWA & Theme** | Installable Progressive Web App with warm paper Light mode (`#FAF9F6`) and harmonized Dark mode (`#141413`) supporting Light / Dark / System preferences. |

---

## Tech Stack

- **Framework:** [Next.js](https://nextjs.org) 16 (App Router + Turbopack), React 19, TypeScript 5
- **Styling & Icons:** [Tailwind CSS](https://tailwindcss.com) v4 (`@tailwindcss/turbopack`), `lucide-react`, Google Fonts (`Inter` + `Newsreader`)
- **Backend & Database:** [Supabase](https://supabase.com) (PostgreSQL, Row-Level Security, Auth, Storage, Postgres Changes Realtime)
- **Rich Text & OCR:** [TipTap](https://tiptap.dev) v3 (`starter-kit`, task lists), [Tesseract.js](https://tesseract.projectnaptha.com/) v7
- **Scripture APIs:** [HelloAO Free Use Bible API](https://bible.helloao.org) with fallback to [bible-api.com](https://bible-api.com)
- **Notifications:** Web Push (`web-push`) with VAPID keys and `public/sw.js`
- **Testing & Quality:** [Vitest](https://vitest.dev) v4, ESLint 9 (`eslint-config-next`)

---

## Architecture

Selah uses a thin Next.js App Router frontend backed directly by Supabase (Postgres + Auth + Storage + Realtime), with server-side Next.js Route Handlers reserved for Web Push delivery and OAuth/email auth callbacks.

```mermaid
flowchart TB
  Client["Browser / Mobile PWA\n(Next.js 16 + React 19 + sw.js)"]
  Proxy["Next.js Proxy\n(src/proxy.ts -> session refresh)"]
  Api["Next.js Route Handlers\n(/api/notifications/push, /api/rings/notify, /auth/callback)"]
  SupaAuth["Supabase Auth"]
  SupaDB["Supabase Postgres + RLS\n(Migrations 001–026 + Triggers + RPCs)"]
  SupaRT["Supabase Realtime\n(Postgres Changes)"]
  SupaStore["Supabase Storage\n(avatars, circle-avatars, notebook-uploads)"]
  BibleAPI["External Scripture APIs\n(HelloAO -> bible-api.com fallback)"]
  WebPush["Browser Push Services\n(VAPID / web-push)"]

  Client --> Proxy
  Client <--> SupaAuth
  Client <--> SupaDB
  Client <--> SupaRT
  Client <--> SupaStore
  Client --> BibleAPI
  Client --> Api
  Api --> SupaDB
  Api --> WebPush
  WebPush --> Client
```

---

## Project Structure

```text
bible-community/
├── public/
│   ├── icons/                 # PWA app icons (192, 512, maskable)
│   └── sw.js                  # Service Worker for Web Push & notification click routing
├── src/
│   ├── proxy.ts               # Next.js 16 session refresh proxy
│   ├── app/                   # App Router pages & Route Handlers
│   │   ├── api/               # /api/notifications/push, /api/rings/notify
│   │   ├── auth/callback/     # Supabase email/recovery auth callback
│   │   ├── circles/[id]/      # Circle Workspace & Settings pages
│   │   ├── dm/[friendshipId]/ # 1-on-1 Friend DM page
│   │   ├── journey/           # Waystone Trail, Notes & Saved views
│   │   ├── members/[id]/      # Member Profile page
│   │   ├── onboarding/        # First-run onboarding wizard
│   │   ├── plans/             # Reading Plans & Custom Schedule manager
│   │   ├── reader/            # Bible Reader (highlights, bookmarks, reflections)
│   │   ├── settings/          # Profile, Theme & Push Notification settings
│   │   └── social/            # Social Hub (Circles & Friends directory)
│   ├── components/            # Feature-scoped UI components (chat, circle, dm, home, journey, members, onboarding, plans, reader, social, ui)
│   └── lib/                   # Domain logic, helpers, Supabase clients, types & unit tests
│       ├── auth/              # Server session helper
│       ├── bible/             # Scripture API client & verse highlight/copy helpers
│       ├── chat/              # Unread DM helpers
│       ├── circle/            # Gatherings/.ics, invite codes, leave-circle, prayer timeline
│       ├── hooks/             # usePinchFontSize
│       ├── journey/           # Notes filter helpers
│       ├── notifications/     # Web Push client & VAPID normalization
│       ├── plans/             # Presets, custom schedules & plan lifecycle helpers
│       ├── storage/           # Storage path extraction & safe localStorage wrapper
│       ├── supabase/          # Browser, server & middleware clients
│       ├── types/             # Generated/typed DB & Circle interfaces
│       └── ui/                # Theme, nav-mode & relative-time helpers
└── supabase/
    └── migrations/            # Ordered SQL migrations (001 through 026)
```

---

## Getting Started

### Prerequisites

- **Node.js 20+** and `npm`
- A [Supabase](https://supabase.com) project with all SQL migrations in [`supabase/migrations/`](./supabase/migrations) applied in order (`001` through `026`)

### Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/YangAaronJr/bible-community.git
cd bible-community

# 2. Install dependencies
npm install

# 3. Configure environment variables (see Configuration below)
cp .env.example .env.local

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create an optimized production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint across the codebase |
| `npm test` | Run all Vitest unit & API route tests |

---

## Configuration

Create a `.env.local` file in the project root (see [`.env.example`](./.env.example)):

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Your Supabase project `anon` public key |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional | Public | VAPID public key for browser `pushManager.subscribe()` |
| `VAPID_PRIVATE_KEY` | Optional | **Server-only** | VAPID private key used by `web-push` (never prefix with `NEXT_PUBLIC_`) |
| `VAPID_SUBJECT` | Optional | Server-only | Contact `mailto:` or `https://` URI for VAPID headers |
| `ESV_API_KEY` | Optional | **Server-only** | Crossway ESV API token for the **ESV** translation (`api.esv.org`) |
| `YVP_APP_KEY` | Optional | **Server-only** | YouVersion Platform App Key for **NIV**, **NASB 2020**, and **NASB 1995** (`platform.youversion.com`) |

> **Tip:** Generate a VAPID keypair locally with `npx web-push generate-vapid-keys`.

---

## Security

Selah is designed for private small-group fellowship and enforces authorization at the database layer:

- **Row-Level Security (RLS):** Every table in PostgreSQL has RLS enabled. Personal progress (`reading_progress`, `plan_chapter_progress`, `custom_schedules`, `verse_highlights`, `verse_bookmarks`) is strictly scoped to `auth.uid() = user_id`.
- **Invite-Only Membership & Admin Guards:** Joining a Circle requires a valid invite code via the `SECURITY DEFINER` `join_circle_by_code` RPC (with row-level locking to enforce `max_members <= 12`). `BEFORE UPDATE` triggers prevent tampering with circle ownership (`created_by`) or reassigning message/prayer scopes.
- **Private Storage & Sign-Out Hygiene:** Uploaded notebook photos use private storage with signed URLs; signing out deletes the device's `push_subscriptions` row and unsubscribes the browser `PushSubscription` so notifications never leak on shared devices.
- **Reporting Vulnerabilities:** If you discover a security or privacy issue, please do **not** open a public issue with exploit details—reach out privately to the repository maintainer or use GitHub's Private Vulnerability Reporting.

---

## How to Contribute

We use a **`staging` → `main`** Pull Request workflow (see [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`AGENTS.md`](./AGENTS.md)):

1. Never commit directly to `main` or `staging`.
2. Create a descriptive branch from **`staging`** (e.g., `fix/reader-scroll-position-123` or `feat/audio-player-29`).
3. Keep commits focused (≤ ~500 LOC per commit) and reference the relevant GitHub issue (`Fixes #...` / `Refs #...`).
4. Run all checks before opening your PR:
   ```bash
   npm test
   npm run lint
   npx tsc --noEmit
   npm run build
   ```
5. Open a Pull Request targeting **`staging`** using the [PR template](./.github/PULL_REQUEST_TEMPLATE.md). Production releases are promoted via a Release PR from `staging` → `main` after verification.

---

## What's Next

See [`CHANGELOG.md`](./CHANGELOG.md) for released changes (all future releases follow [Semantic Versioning](https://semver.org/)), and [GitHub Issues](https://github.com/YangAaronJr/bible-community/issues) for active roadmap items:

- **Reader Enhancements:** Bible Keyword Search (`#113`), Self-Hosted Bible Data & Offline Packaging (`#103`)
- **Fellowship & Planning:** Full In-App Calendar View (`#156`), Improved Notebook OCR (`#87`)
- **Mobile & Production Hardening:** Capacitor / Expo Mobile Packaging (`#101`), Native Push APNs/FCM (`#102`), Server-Only Push Service-Role Hardening (`#173`), Rate Limiting & E2E CI (`#107`), App Store Compliance (`#104`, `#105`, `#106`)

---

## License

<!-- TODO: Add a LICENSE file (e.g., MIT or Private/All Rights Reserved) and update this section accordingly -->
This project is currently unlicensed / all rights reserved. Add a `LICENSE` file to specify open-source or distribution terms.

---

## Acknowledgements

- [HelloAO Free Use Bible API](https://bible.helloao.org) & [bible-api.com](https://bible-api.com) for open Scripture access
- [Berean Standard Bible (BSB)](https://berean.bible), World English Bible (WEB), KJV, and ASV public-domain / open-licensed translations
- [Supabase](https://supabase.com), [Next.js](https://nextjs.org), [TipTap](https://tiptap.dev), [Tesseract.js](https://tesseract.projectnaptha.com/), and [Lucide](https://lucide.dev)
- README structure inspired by Giorgi Kobaidze's [15 Essential Sections Every README Needs](https://dev.to/georgekobaidze/15-essential-sections-every-readme-needs-give-your-project-what-it-deserves-fie)

---

## Author

**Aaron Yang** — [@YangAaronJr](https://github.com/YangAaronJr)

Questions, feedback, or fellowship ideas? Open an [issue](https://github.com/YangAaronJr/bible-community/issues) or reach out via GitHub.
