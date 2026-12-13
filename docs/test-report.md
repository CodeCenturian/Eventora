# Eventora test report

Run on 13 December 2026.

| Check | Result |
| --- | --- |
| Backend and frontend production builds | Passed |
| Vitest and Supertest on local PostgreSQL | 4 suites, 15 passed |
| Vitest and Supertest on Neon Postgres | 4 suites, 15 passed |
| Application connection to the Neon pooler | All 3 migrations visible |
| Desktop Chrome smoke test | Registration, login, search, sold-out state, booking, cancellation, add/edit/delete event, and add seats passed |
| Chrome at 390 px | Catalogue rendered without horizontal overflow |

## Database coverage

- Authentication covers invalid input, password hashing, duplicate email, login from a fresh connection, and admin authorization.
- Events cover case-insensitive code uniqueness, combined search filters, seat additions, and hiding past or deleted events from the public catalogue.
- Bookings cover invalid ticket counts, concurrent requests for the last seats, price snapshots after an event price change, ownership, concurrent cancellation, and the start-time cutoff for booking and cancellation.

Set `TEST_DATABASE_URL` to a direct development or test connection and run `npm test` from `backend` to reproduce the database checks. The suite skips four database-backed cases when the variable is absent.
