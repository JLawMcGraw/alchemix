# Testing Guide - AlcheMix API

Tests run with Vitest and need no database, network or API key: PostgreSQL, email and Claude are mocked.

## Commands

Run these in `api/`:

| Command | Runs |
|---------|------|
| `npm test` | Everything. Use this before committing |
| `npm run test:unit` | `src/utils/` and `src/middleware/` |
| `npm run test:db` | `src/database/` |
| `npm run test:routes` | `src/routes/` |
| `npm run test:auth` | Auth routes only |
| `npm test -- src/services` | One folder or file |
| `npm run test:watch` | Re-runs as files change |
| `npm run test:coverage` | Coverage report |

`npm run test:all` runs only unit, database and route tests. It leaves out `src/services/` and `src/config/`, which hold about half the tests, so prefer `npm test`.

## Where tests go

Next to the code they test, as `name.test.ts`. They are found automatically.

| Folder | What the tests cover |
|--------|----------------------|
| `src/routes/` | Status codes, input checks and response shape, using `supertest` with the service mocked |
| `src/services/` | Business rules: ingredient matching, the bartender, imports |
| `src/middleware/`, `src/utils/`, `src/config/` | Sign-in, CSRF, rate limits, validation |
| `src/database/` | The query helpers in `db.ts`, with `pg` mocked |

Mock the database like this:

```typescript
vi.mock('../database/db', () => ({
  queryOne: vi.fn(),
  queryAll: vi.fn(),
  execute: vi.fn(),
  transaction: vi.fn(),
}));
```

## What these tests can't catch

SQL is never run, so a wrong column name or a broken migration in `schema.sql` passes. Try such changes against a copy of a real database. In CI, the API's Docker image is also started to check that it becomes healthy.

## The bartender's answers

`npm run eval` asks a running API 22 questions and checks the answers. It uses the Claude API, so each run costs money. Run it after changing the prompt, the tools or the model.
