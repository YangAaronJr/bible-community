<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project Collaboration Rules

- **Read `CONTRIBUTING.md` first:** Follow the branching, Conventional Commits, ~500 LOC commit limit, migration, and verification guidelines in [`CONTRIBUTING.md`](./CONTRIBUTING.md) before making any changes.
- **Keep living user docs in sync:** When a PR adds or changes user-facing features or onboarding flows, update [`docs/overview.md`](./docs/overview.md) and/or [`docs/getting-started.md`](./docs/getting-started.md) alongside [`README.md`](./README.md) (see [`docs/README.md`](./docs/README.md)); never commit private Google Doc URLs/IDs or personal invite codes.
- **Always ask for clarification first:** Whenever requirements, scope, UI direction, or user intent are unclear or have multiple reasonable interpretations, ask the user before acting or making assumptions.

## Swarm Agent Roles (3-Agent Structure)

- **`backend` (Backend & Non-UI Tests):** Owns `supabase/migrations/*`, `src/lib/*`, `src/app/api/*`, `src/proxy.ts`, `src/app/auth/callback/route.ts`, `public/sw.js`, and non-UI unit/route tests (`**/*.test.ts` + test runner config). Does not edit UI components, pages, `globals.css`, or `layout.tsx`.
- **`gui` (GUI & Design):** Owns `src/app/globals.css`, `src/app/layout.tsx`, `src/components/**`, and `src/app/**/page.tsx`. Maintains a cohesive Charlie-inspired minimalist warm paper/sage aesthetic across light and `.dark` modes. Does not edit migrations, `src/lib/*`, API routes, `sw.js`, or test files.
- **`reviewer` (Code Reviewer & Browser QA — Read-Only):** Verifies diffs, RLS/type alignment, tests, `npm run lint`, `npm run build`, and live Light/Dark + mobile (`390×844`) browser behavior without directly editing source files.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
