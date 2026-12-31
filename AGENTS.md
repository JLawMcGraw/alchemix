# AGENTS.md

## Build/Test Commands
- **Lint:** `npm run lint` (Next.js ESLint)
- **Type check:** `npm run type-check` (runs tsc for frontend, api, and recipe-molecule)
- **All tests:** `npm run test:all` (frontend + API)
- **Frontend tests:** `npm test` or `npx vitest run src/path/to/file.test.ts`
- **API tests:** `npm run test:api` or `cd api && npx vitest run src/path/to/file.test.ts`
- **Watch mode:** `npm run test:watch` or `cd api && npm run test:watch`

## Code Style
- **TypeScript:** Strict mode enabled. Use explicit types for function params/returns.
- **Imports:** Group by external, internal (`@/`), relative. Use path aliases (`@/*` → `./src/*`).
- **Naming:** PascalCase for components/classes, camelCase for functions/variables.
- **React:** Functional components with `forwardRef` when needed. CSS Modules for styling.
- **Error handling (API):** Use typed errors from `api/src/errors/AppError.ts` (ValidationError, NotFoundError, etc.). Wrap async handlers with `asyncHandler()`.
- **Tests:** Colocate with source as `*.test.ts(x)`. Use Vitest with globals enabled.
- **Documentation:** JSDoc for utilities/services explaining purpose, usage, and examples.
- **No `any` types**, and no `console.log` in the API (use the Winston logger in `api/src/utils/logger.ts`).
- **Styles:** Use the design tokens in `src/styles/globals.css`, not fixed colors. The full spec is `alchemix-design-system.md`.

## Working on Changes
- Before calling work finished, run the tests for everything it touches, the type check and lint. For UI changes, check the page for browser console errors.
- API tests mock the database, so try new SQL and migrations on a copy of a real one.
- Update the affected docs with each change: `README.md` for features and setup, `Documentation/ARCHITECTURE.md` for structure, `Documentation/DEV_NOTES.md` for decisions and workarounds, `Documentation/PROJECT_PROGRESS.md` for known gaps and what's next. Don't write session logs or test counts.

## Git
- Commit or push only when asked. Use conventional commits.
- Never use `--force` or `--amend` without permission.

## Where Things Are
- Frontend (port 3001) is in `src/`, the API (port 3000) in `api/`, shared code in `packages/`. PostgreSQL runs on port 5432. `npm run dev:all` starts the frontend and API.
- `Documentation/ARCHITECTURE.md` explains how they fit together.
