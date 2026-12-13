# Eventora

Eventora is an event ticket booking app built for the Incubyte TDD kata. Users can discover upcoming events, filter the catalogue, reserve seats, and cancel a booking before the event starts. Administrators can create, edit, and delete events and add ticket inventory.

The API uses Express, TypeScript, and Neon Postgres through `pg`. The frontend uses React, Vite, and Tailwind CSS. Vitest and Supertest exercise the API.

## Run locally

Use Node.js 22 or newer and a Postgres database. For Neon, use a development branch and copy its pooled and direct connection strings from the Neon Console.

Create a root `.env` from [the example](.env.example). Keep this file local.

| Variable | Value |
| --- | --- |
| `PORT` | API port, defaults to `5000` |
| `DATABASE_URL` | Pooled Neon connection for the API |
| `DATABASE_URL_UNPOOLED` | Direct Neon connection for migrations and setup commands |
| `JWT_SECRET` | Random signing secret of at least 32 bytes |
| `TEST_DATABASE_URL` | Optional direct connection to a development or test database |

Generate a signing secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

In one terminal, install the API, apply its migrations, and start it.

```sh
cd backend
npm ci
npm run db:migrate
npm run dev
```

In another terminal, start the frontend from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173` and register an account. Vite proxies `/api` requests to the backend. Run `npm run build` in each package to create production builds.

For sample events, run `npm run db:seed` from `backend`. To grant admin access, register an account first, then run `npm run admin:promote -- your-email@example.com` from `backend`. Sign out and back in to see the Manage tab.

## REST API

Registration and login return a user and an eight-hour JWT. All other endpoints require an `Authorization: Bearer <token>` header.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Register with `email` and `password` |
| POST | `/api/auth/login` | Sign in with `email` and `password` |
| GET | `/api/events` | Browse upcoming events |
| GET | `/api/events/search` | Filter by `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, or `maxPrice` |
| GET | `/api/events/manage` | List events for administrators, including events that have started |
| POST | `/api/events` | Create an event as an administrator |
| PUT | `/api/events/:id` | Update event details as an administrator |
| DELETE | `/api/events/:id` | Remove an event from the catalogue as an administrator |
| POST | `/api/events/:id/add-seats` | Add inventory using `{ "seats": 50 }` as an administrator |
| POST | `/api/events/:id/book` | Reserve tickets using `{ "tickets": 2 }` |
| GET | `/api/bookings/me` | List your bookings |
| POST | `/api/bookings/:id/cancel` | Cancel your booking before the event starts |

Event payloads use `eventCode`, `name`, `venue`, `category`, `startsAt`, `ticketPrice`, and `seatsAvailable`. Dates use ISO 8601 with an offset. Prices are stored in integer paise, and a booking retains the total calculated at purchase. Event codes are normalized to uppercase and reserved after deletion so historical bookings keep their event reference. Transactions lock the affected rows when reserving or returning seats.

## Screenshots

![Upcoming events with search filters and ticket availability](docs/screenshots/events.png)

See [My bookings](docs/screenshots/bookings.png), [Manage events](docs/screenshots/manage.png), and the [mobile catalogue](docs/screenshots/mobile.png).

## Testing

Run `npm test` from `backend`. Set `TEST_DATABASE_URL` to enable tests against Postgres. The database role must be able to create schemas. Each run creates and removes its own uniquely named test schema. See the [test report](docs/test-report.md) for the checks and observed results.

The Git history includes failing tests, passing implementations, a Postgres regression found during verification, and the transaction refactor. AI-assisted commits carry co-author trailers.

## My AI Usage

- **ChatGPT** helped with the initial project plan, technology choices, and repository setup.
- **OpenAI Codex** drafted and ran the API tests, implemented the Express routes and SQL migrations, built the React screens, and followed Neon's official setup guide to configure the development branch and Codex integration. It also ran the browser checks, captured screenshots, and drafted this documentation.
- **Reflection** — AI accelerated setup and implementation, but live verification exposed a problem the request tests missed. Running the suite on Postgres surfaced a parameter type mismatch in a booking insert. The failing database test and its fix are recorded as separate commits. The Neon rerun also showed why database integration tests need enough time for network round trips.

Before submitting, create `prompts/` and add the original conversation exports or share links for the initial ChatGPT setup and the Codex implementation session.
