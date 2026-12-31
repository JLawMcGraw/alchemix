# Test Utilities

`setup.ts` is loaded before every API test (see `vitest.config.ts`). The other files are optional helpers.

| File | Contents |
|------|----------|
| `setup.ts` | `createMockDbFunctions()`, an in-memory `testStore`, and sample users and recipes |
| `helpers.ts` | Test tokens (valid, expired, malformed), sample data and query strings |
| `assertions.ts` | Checks for response shape, pagination and common errors |
| `mocks.ts` | Fake requests, responses, token blacklist and environment variables |

Current tests mostly mock what they need themselves with `vi.mock`, rather than importing these. `createTestDatabase()` and `cleanupTestDatabase()` are left from before PostgreSQL: don't use them in new tests.

See [TESTING.md](../../TESTING.md) for how to run and write tests.
