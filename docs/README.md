# Selah Documentation

This directory is the **single source of truth** for Selah's user-facing product documentation and point-in-time testing snapshots.

---

## Structure

### Living Docs (Updated in Place)
Living docs have **no date in their filename**—Git tracks their history, and each file carries a `Last Updated` and `Version` header at the top.

| File | Audience | Purpose |
| --- | --- | --- |
| [`overview.md`](./overview.md) | Friends, testers, pastors & new users | Plain-language mission, guiding principles, feature overview, and roadmap. |
| [`getting-started.md`](./getting-started.md) | First-time users & beta testers | 2-minute PWA install instructions and walkthrough of Selah's built-in 4-step onboarding. |

### Dated Snapshots (Point-in-Time Records)
Point-in-time documents include a `YYYY-MM-DD-` prefix and are never overwritten—they preserve historical context for specific test rounds or design milestones.

- [`testing/`](./testing) — Beta test kits, walkthrough plans, and testing notes (e.g., `2026-12-20-friend-beta-v1.3.1.md`).
- [`archive/`](./archive) — Retired or historical artifacts (e.g., `vision-v1.html`).

---

## Update Cadence (Hybrid)

1. **Feature PRs (`feat/*` → `staging`):**
   - If a PR adds, removes, or changes a user-facing feature or onboarding step, update [`overview.md`](./overview.md) and/or [`getting-started.md`](./getting-started.md) (and root [`README.md`](../README.md)) in the same PR.
2. **MINOR & MAJOR Releases (`staging` → `main`):**
   - Alongside updating `package.json` and [`CHANGELOG.md`](../CHANGELOG.md), verify that [`overview.md`](./overview.md) and [`getting-started.md`](./getting-started.md) reflect the release and bump their `Last Updated` / `Version` headers.
   - Sync the updated living docs to your shareable **Google Doc(s)** (see below).
   - `PATCH` bug-fix releases do not require a Google Doc sync unless onboarding or user-facing behavior changed.

---

## Sharing with Non-Technical Friends (Google Docs Sync)

Because this repository is **public**, keep private Google Doc URLs, document IDs, and personal Circle/Friend invite codes **out of Git** (store them locally or in private notes).

When cutting a `MINOR` or `MAJOR` release:
1. Update [`overview.md`](./overview.md) and [`getting-started.md`](./getting-started.md) in the repo first.
2. Sync their contents into your live Google Doc(s) (either via the Antigravity `gdocs` integration or by pasting plain text) so friends and testers always have a current, easy-to-read link.
