# Testing Guide for Claude Code

| What | Command |
|------|---------|
| Frontend | `npm test` |
| API | `cd api && npm test` |
| Molecule package | `cd packages/recipe-molecule && npm test` |
| Spirits package | `cd packages/spirits && npm test` |
| One file | `npx vitest run src/path/to/file.test.ts` (in `api/` for API files) |
| Types and lint | `npm run type-check`, `npm run lint` |

- Before a commit, run the suites for everything the change touches, plus types and lint.
- Tests sit next to the code as `*.test.ts` or `*.test.tsx`.
- API tests mock the database, so they can't show that SQL or a migration works. Check those against a copy of a real database.
- Report failures with their output.

Details: `api/TESTING.md`.
