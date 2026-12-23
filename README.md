# Rafting operations

Reservations, departures, staff and pickups for Adventure Rafting Bled.
Astro SSR + Svelte + Tailwind on Cloudflare Workers, with D1 through Drizzle.

## Develop

```sh
npm install
echo "BETTER_AUTH_SECRET=$(openssl rand -hex 32)" > .dev.vars
npm run db:migrate
npm run seed          # demo data; replaces everything in the local database
npm run dev -- --host
```

Demo logins: `admin@`, `ops@`, `guide@`, `driver@`, `both@demo.test`, password `demo-password`.
Stop the dev server before seeding again.

| Command | What it does |
|---|---|
| `npm run check` | Types |
| `npm test` | Domain tests on an in-memory D1 |
| `npm run test:e2e` | Browser tests on the local demo data |
| `npm run db:generate` | New migration after editing `src/db/schema.ts` |

## Layout

- `src/domain/` – business rules and queries. Functions take `db`, so tests can pass their own.
- `src/actions/` – input validation and role checks, then a domain call. Actions are public endpoints.
- `src/pages/`, `src/components/` – screens. Svelte only where the page is interactive.
- `migrations/` – includes the triggers that stop overbooking. Do not check capacity in code only.

Rules worth knowing:

- Dates and times are Ljubljana wall-clock strings. Money is integer cents.
- `getSchedule`, `getManifest` and `listPickups` feed guide and driver screens. Never add money to them.
- Every departure has two transfers with their own drivers: around Bled → activity, and activity → around Bled.
  Bookings' pickups are the stops. People without one join at the departure's meeting point.
- An inquiry is a booking with status `inquiry`. It takes no places.

## Deploy

Use the Workers **paid** plan: password hashing needs more than the free 10 ms of CPU, and it
gives 30 days of database restore instead of 7.

1. `npx cf d1 create --name rafting-ops --jurisdiction eu`. The region cannot be changed later.
2. Put the returned ID into `cloudflare.config.ts` and the `db:migrate` script.
3. `npx cf d1 migrations apply <id>`
4. Create `.secrets` with a new `BETTER_AUTH_SECRET=…`, then `npm run build` and `npx cf deploy --secrets-file .secrets`.
5. First administrator:
   `npx cf d1 query <id> --sql "$(ADMIN_PASSWORD='…' node scripts/create-admin.ts 'Full Name' email@example.com)"`

## Recovery

D1 Time Travel restores the database to any minute of the last 30 days (`npx cf d1 time-travel`).
Try a restore on a test database before the season. `Reservations → Export CSV` is the readable copy.
