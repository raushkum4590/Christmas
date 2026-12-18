# Church Christmas Contribution & Expense Management System

Track Christmas contribution targets, contributions from many people towards each target, partial payments, expenses with receipts, and a live financial summary. Data is stored in Neon PostgreSQL, and Google Sheets can hold a synced reporting/backup copy.

| Layer | Stack |
|---|---|
| Frontend | Angular 21 (standalone components, signals, zoneless), Tailwind CSS v4, Lucide icons, Chart.js, Reactive Forms |
| Backend | Node.js, Express 5, TypeScript, Zod validation, JWT (httpOnly cookie) auth |
| Database | Neon PostgreSQL, Drizzle ORM, Drizzle Kit migrations |
| Integration | Google Sheets API via a service account (server-side only) |

> **Why Angular 21 rather than 22?** Angular CLI 22 requires Node ≥ 22.22.3 / 24.15. Angular 21.2 runs on Node ≥ 20.19 / 22.12. After upgrading Node you can move to 22 with `npx ng update @angular/core@22 @angular/cli@22`.

## Quick start

```bash
npm install                 # installs root, backend and frontend (npm workspaces)
cp .env.example .env        # then fill in DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD
npm run db:migrate          # creates the tables in Neon (migration is in backend/drizzle/)
npm run db:seed             # creates the admin user + sample data
npm run dev                 # API on :3000 and Angular on :4200 together
```

Open http://localhost:4200 and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

During development, Angular proxies every `/api` request to Express ([frontend/proxy.conf.json](frontend/proxy.conf.json)), so there is no CORS setup.

## Scripts (repo root)

| Command | What it does |
|---|---|
| `npm run dev` | Runs Express (`tsx watch`) and `ng serve` together with `concurrently` |
| `npm run build` | Compiles the backend to `backend/dist` and the Angular app to `frontend/dist` |
| `npm start` | Runs the compiled API. With `NODE_ENV=production` it also serves the Angular build, so you deploy one process. |
| `npm test` | Unit tests for the contribution-splitting and balance calculations |
| `npm run db:generate` | Generates a new SQL migration after you edit `backend/src/db/schema.ts` |
| `npm run db:migrate` | Applies pending migrations to `DATABASE_URL` |
| `npm run db:push` | Pushes the schema directly with no migration file (prototyping only) |
| `npm run db:studio` | Opens Drizzle Studio |
| `npm run db:seed` | Creates/updates the admin. Adds sample data only if there are no requirements yet. |
| `npm run db:seed -- --reset` | **Deletes** all requirements, contributions, contributors, expenses and sync logs, then reloads the sample data |
| `npm run db:seed -- --admin-only` | Creates/updates the admin account only |

## How the money is calculated

All figures come from the database on every request. Nothing is cached or hard-coded. The logic lives in [backend/src/services/calculations.ts](backend/src/services/calculations.ts) and is covered by tests.

- **Received** for a requirement = the sum of its contributions. One requirement can have many contributors, and one person can contribute many times.
- **Pending** = `max(target − received, 0)`. Money collected beyond the target shows as *excess*. It never goes negative.
- **Status**: *Completed* when received ≥ target, *Partially Paid* when 0 < received < target, *Pending* when nothing has been received.
- **Remaining balance** = total received − total expenses. Pending amounts are **never** counted as money in hand.
- **Completion %** = money covering targets ÷ total target. Excess on one requirement does not count towards another.

Example from the seed data: *Christmas Decoration*, target ₹200. Person A gives ₹100 and Person B gives ₹100, so Received is ₹200, Pending is ₹0 and the status is Completed.

## Roles

- **admin**: can create, edit and delete everything, run syncs, and manage users and settings.
- **viewer**: can only see the dashboard. Every other page and API route is admin-only. Share a viewer's login from **Settings → Users** with the share icon.

Every API route except login requires a session. Write routes also require `admin`. Manage users under **Settings**.

## Google Sheets setup

Neon is the source of truth. The sheet is a reporting/backup view.

1. In Google Cloud Console, create a project and enable the **Google Sheets API**.
2. Under **IAM & Admin → Service Accounts**, create a service account and add a **JSON key**.
3. Create a Google Sheet. **Share it with the service account's email as Editor.**
4. In `.env`, set `GOOGLE_SHEET_ID` and either `GOOGLE_SERVICE_ACCOUNT_KEY_FILE` (path to the JSON) or `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_PRIVATE_KEY`. Restart the API.

The API creates these tabs if they are missing: **Dashboard Summary, Contribution Requirements, Contributors, Expenses, Financial Summary**.

- **Automatic sync**: after every successful write (contribution, requirement, contributor, expense or settings change), a sync runs about 3 seconds later. Bursts of edits are combined into one sync, and a sync failure never fails the save. You can switch this off on the Google Sheets page.
- **Manual sync**: use the *Sync to Google Sheets* button.
- **No duplicates**: each sync clears the five tabs and rewrites them from the database.
- Every attempt is recorded in `sync_logs` and shown with its timestamp on the Google Sheets page and in the top-bar badge.
- Credentials stay on the server and never reach Angular.

## Environment variables

See [.env.example](.env.example).

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Neon **pooled** connection string (`?sslmode=require`) |
| `JWT_SECRET` | yes in production | Signs session cookies. Use 48+ random bytes. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | for seeding | Admin account created by `db:seed` |
| `PORT` | no (3000) | API port. If you change it, also change `frontend/proxy.conf.json`. |
| `NODE_ENV` | no | `production` turns on secure cookies and serves the Angular build |
| `JWT_EXPIRES_IN` | no (`7d`) | Session lifetime |
| `DB_POOL_MAX` | no (5) | Postgres pool size |
| `UPLOAD_DIR` | no (`uploads`) | Receipt storage folder, relative to `backend/` |
| `GOOGLE_SHEET_ID` | for Sheets | Target spreadsheet |
| `GOOGLE_SERVICE_ACCOUNT_KEY_FILE` | for Sheets (option A) | Path to the JSON key |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_PRIVATE_KEY` | for Sheets (option B) | Inline credentials |

## Database

Tables are defined in [backend/src/db/schema.ts](backend/src/db/schema.ts). The initial migration is [backend/drizzle/0000_init.sql](backend/drizzle/0000_init.sql).

`users`, `contribution_requirements`, `contributors`, `contributions` (FK → requirement, FK → contributor), `expenses`, `sync_logs`, plus `app_settings` (church name, year, auto-sync toggle).

- Money uses `NUMERIC(12,2)`, with `CHECK` constraints for amount > 0 and target ≥ 0.
- Foreign keys are `ON DELETE RESTRICT`. Deleting a requirement that already has contributions is refused unless the caller confirms (`?force=true`). The UI asks first.
- Indexes cover requirement, contributor, contribution date, expense category, expense date and sync time.

## API

All routes are under `/api`. JSON in and out, except expenses, which use `multipart/form-data` for the optional `receipt` file (JPG/PNG/WEBP/HEIC/PDF, max 5 MB).

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login`, `/auth/logout` | Sets/clears the httpOnly session cookie. Login is rate-limited. |
| GET | `/auth/me` | Current user |
| POST | `/auth/change-password` | |
| GET/POST | `/requirements` | GET includes each requirement's contributions, received, pending and status |
| GET/PUT/DELETE | `/requirements/:id` | `DELETE ?force=true` also removes its contributions |
| GET/POST | `/contributions` | Filters: `requirementId`, `contributorId`, `from`, `to`, `search`. POST accepts `contributorId` **or** `contributorName` (+ `contributorPhone`). A matching name + phone reuses the existing contributor. |
| PUT/DELETE | `/contributions/:id` | |
| GET/POST | `/contributors` | GET includes totals |
| GET/PUT/DELETE | `/contributors/:id` | GET includes full history. DELETE is refused while contributions exist. |
| GET/POST | `/expenses` | Filters: `category`, `paymentMethod`, `from`, `to`, `search` |
| PUT/DELETE | `/expenses/:id` | PUT accepts `removeReceipt=true` |
| GET | `/dashboard/summary` | All dashboard figures and chart data |
| GET | `/reports/financial` | Report page data |
| POST | `/sheets/sync` | Manual sync (admin) |
| GET | `/sheets/status` | Configuration, last sync and history |
| GET/PUT | `/settings` | |
| GET/POST/PUT/DELETE | `/users`, `/users/:id` | Admin only. The last admin can't be removed or demoted. |

## Deployment notes

- `npm run build`, then `NODE_ENV=production npm start` on any Node host (Render, Railway, a VPS, etc.). Express serves both `/api` and the Angular app.
- Receipts are saved to local disk (`backend/uploads`). On hosts with ephemeral disks, use a persistent volume. For serverless hosts, move receipts to object storage.
- Run `npm run db:migrate` against the production database as part of each release.

## Project structure

```
church-christmas-app/
├─ package.json            # workspaces + root scripts (concurrently)
├─ .env.example
├─ backend/
│  ├─ drizzle.config.ts
│  ├─ drizzle/             # generated SQL migrations
│  └─ src/
│     ├─ config/env.ts
│     ├─ db/               # schema, client, seed
│     ├─ middleware/       # auth, errors, uploads
│     ├─ controllers/      # request handling + validation
│     ├─ routes/           # route table
│     ├─ services/         # calculations (+tests), data queries, Google Sheets, settings
│     └─ utils/
└─ frontend/
   ├─ proxy.conf.json
   └─ src/app/
      ├─ components/       # shell, modal, forms, charts, widgets
      ├─ pages/            # the nine pages
      ├─ services/         # API, auth, UI (toasts/confirm), settings
      ├─ models/
      └─ shared/           # pipes (₹ formatting, dates)
```
