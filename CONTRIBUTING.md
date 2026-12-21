# Contributing to Bible Community (Selah)

Thank you for your interest in contributing to **Bible Community (Selah)**! This guide outlines our workflow, coding standards, and verification expectations.

---

## Core Guiding Principles

Before proposing a feature or UI change, keep Selah's design ethos in mind:

1. **Grace over Guilt:** No resetting streaks, timers, or pressure metrics.
2. **True Intimacy:** Invite-only Circles capped at 12 members—no public feeds, leaderboards, or vanity counters.
3. **Physical–Digital Harmony:** Support paper Bibles and handwritten notebooks as first-class workflows.
4. **Gentle Fellowship:** Calm, warm minimalist design across both Light (`#FAF9F6`) and Dark (`.dark` `#141413`) modes.

---

## Branching & Pull Request Workflow (`staging` → `main`)

- **Never commit or push directly to `main` or `staging`.**
- Branch from **`staging`** for all features, bug fixes, and docs updates using a descriptive name:
  - `feat/<short-description>-<issue-number>`
  - `fix/<short-description>-<issue-number>`
  - `docs/<short-description>`
  - `chore/<short-description>`
- Open Pull Requests targeting **`staging`** so changes can be tested on the staging deployment first.
- Production releases are promoted via a Release Pull Request from **`staging` → `main`** once staging is verified.
- Only branch directly from `main` for urgent production hotfixes (and back-merge `main` into `staging` afterward).

---

## Commit Guidelines

- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).
- Reference the relevant GitHub issue(s) in commits and PR descriptions (`Fixes #123` or `Refs #123`).
- Keep commits focused and readable—**aim for ≤ ~500 lines of code per commit**, splitting larger PRs into logical commits when needed.

---

## Local Setup & Verification

1. Follow the setup instructions in [`README.md`](./README.md#getting-started).
2. If your change adds a database migration, place it in [`supabase/migrations/`](./supabase/migrations) with the next sequential prefix (`024_...sql`), enable Row-Level Security (RLS) on any new tables, and update [`src/lib/types/database.ts`](./src/lib/types/database.ts) if needed.
3. Run all verification checks before opening or updating a PR:

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

4. For UI changes, verify both **Light & Dark mode** and a mobile viewport (`390×844`) including safe-area spacing.

---

## Versioning & Releases

All future releases follow [Semantic Versioning 2.0.0](https://semver.org/) (`MAJOR.MINOR.PATCH`):

- **MAJOR (`X.0.0`):** Breaking changes to schema, APIs, or core user workflows.
- **MINOR (`1.X.0`):** Backwards-compatible new features or enhancements.
- **PATCH (`1.2.X`):** Backwards-compatible bug fixes, security patches, and polish.

When cutting a release:
1. Promote verified changes from `staging` → `main` via a Release Pull Request.
2. Update `package.json`'s `"version"` and move `[Unreleased]` entries in [`CHANGELOG.md`](./CHANGELOG.md) under the new `## [X.Y.Z] — YYYY-MM-DD` heading.
3. For `MINOR` or `MAJOR` releases, review [`docs/overview.md`](./docs/overview.md), [`docs/getting-started.md`](./docs/getting-started.md), and [`README.md`](./README.md) so they match the release (bump `Last Updated` / `Version`), then sync the updated living docs to the shareable Google Doc(s).
4. Tag the release commit on `main` as `vX.Y.Z` and publish the matching GitHub Release.

---

## Documentation Maintenance

User-facing product docs live in [`docs/`](./docs/README.md) as the single source of truth:

- **Living docs** ([`docs/overview.md`](./docs/overview.md), [`docs/getting-started.md`](./docs/getting-started.md)) stay undated and are updated in place when a feature PR changes user-facing behavior or onboarding, and verified/synced to Google Docs on every `MINOR`/`MAJOR` release.
- **Point-in-time snapshots** (beta test plans in `docs/testing/`, retired artifacts in `docs/archive/`) use a `YYYY-MM-DD-` filename prefix and remain immutable historical records.
- Because this repository is public, never commit private Google Doc URLs/IDs or personal Circle/Friend invite codes.

---

## Issue & Bug Reporting

- Use the provided [GitHub Issue templates](./.github/ISSUE_TEMPLATE) for bug reports and feature tasks.
- For **security or privacy vulnerabilities**, do not post exploit details in a public issue—contact the maintainer privately or use GitHub's Private Vulnerability Reporting.
