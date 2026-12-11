<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project Collaboration Rules

- **Read `CONTRIBUTING.md` first:** Follow the branching, Conventional Commits, migration, and verification guidelines in [`CONTRIBUTING.md`](./CONTRIBUTING.md) before making any changes.
- **Always ask for clarification first:** Whenever requirements, scope, UI direction, or user intent are unclear or have multiple reasonable interpretations, ask the user before acting or making assumptions.
- **Use a Pull Request workflow (`staging` → `main`):**
  - Never commit or push directly to `main` or `staging`.
  - For all feature/fix work, create a descriptive branch from `staging`, reference the relevant GitHub issue numbers in commits and PR descriptions (e.g., `Fixes #...` / `Refs #...`), and open a Pull Request targeting **`staging`** for testing on the staging deployment.
  - To release to production (live PWA), open a Release Pull Request from **`staging` → `main`** once changes are verified on staging.
  - Only branch directly from `main` for urgent production hotfixes (and back-merge `main` into `staging` afterward).
- **Commit rules:** Never commit more than ~500 LOC at once. Break Pull Requests into multiple commits if necessary.

## Swarm Agent Roles (3-Agent Structure)

- **`backend` (Backend & Non-UI Tests):** Owns `supabase/migrations/*`, `src/lib/*`, `src/app/api/*`, `src/proxy.ts`, `src/app/auth/callback/route.ts`, `public/sw.js`, and non-UI unit/route tests (`**/*.test.ts` + test runner config). Does not edit UI components, pages, `globals.css`, or `layout.tsx`.
- **`gui` (GUI & Design):** Owns `src/app/globals.css`, `src/app/layout.tsx`, `src/components/**`, and `src/app/**/page.tsx`. Maintains a cohesive Charlie-inspired minimalist warm paper/sage aesthetic across light and `.dark` modes. Does not edit migrations, `src/lib/*`, API routes, `sw.js`, or test files.
- **`reviewer` (Code Reviewer & Browser QA — Read-Only):** Verifies diffs, RLS/type alignment, tests, `npm run lint`, `npm run build`, and live Light/Dark + mobile (`390×844`) browser behavior without directly editing source files.
