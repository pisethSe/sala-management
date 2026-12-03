# sala-management

Sala School Management, a school management system for students, teachers, classes, attendance, grades, timetable, fees, library, notices, calendar and reports.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js (App Router) + Tailwind CSS v4 + shadcn/ui, React 19, plain JavaScript |
| Backend | NestJS (TypeScript) REST API with Redis caching |
| Database | Supabase PostgreSQL, reached through `pg` with automatic SSL |
| Auth | Supabase Auth (ES256 JWTs, verified against the public JWKS) |
| Deployment | Docker Compose (frontend, backend, Redis) |

- **Frontend** — `frontend/`: the UI (App Router, one route per module). Styling is Tailwind utilities plus a small set of component classes defined in `app/globals.css` from theme tokens. shadcn/ui components (Button, Card, Badge, Dialog, Table, Field, Input, Alert, Progress…) carry the UI. Fonts come from `next/font/google`: Kantumruy Pro (Khmer subset) and Bricolage Grotesque.
- **Backend** — `backend/`: the API. Modules: `students` (full CRUD, server-assigned IDs and codes), `school-data` (the whole school document as one JSONB row), `database` (the `pg` pool and schema), `redis` (cache with graceful fallback), `auth` (JWT guard), `health`.
- **Auth**: every API call carries the Supabase session's access token as a Bearer header; the NestJS `JwtAuthGuard` verifies the signature against the project's JWKS (`SUPABASE_URL` + `/auth/v1/.well-known/jwks.json`) and rejects anything else with 401. Only `GET /api/health` is public. Roles (Admin/Teacher/Accountant) come from the JWT's `app_metadata.role` — set per user in the Supabase dashboard (Authentication → Users → edit user → Raw user JSON → `"app_metadata": {"role": "Admin"}`); users without an explicit role default to Admin. RLS is enabled on `students` and `school_data` with no policies: the API connects as `postgres` (bypasses RLS), the Supabase Data API is denied.
- Redis caches the students list and the school document (read-through, invalidated on writes, 300s TTL). If Redis is down the API keeps serving from the database.
- The database stores students in their own table; everything else (settings, teachers, classes, attendance, exams, grades, fees, payments, books, notices, events, timetable) is one JSONB document.

## Running with Docker

```bash
cp .env.example .env        # then fill in DATABASE_URL
docker compose up --build
```

- Frontend: http://localhost:3000
- API: http://localhost:3001/api
- Health check: http://localhost:3001/api/health

## Running without Docker

Backend (needs a local or remote Redis; without `REDIS_URL` it skips caching):

```bash
cd backend
cp .env.example .env.local  # then fill in DATABASE_URL, SUPABASE_URL
npm install
npm run db:init             # creates the tables (and enables RLS)
npm run start:dev           # http://localhost:3001/api
```

Frontend:

```bash
cd frontend
npm install
npm run dev                 # http://localhost:3000
```

First run: open the app, sign up with your email, confirm the link, sign in.
For instant sign-in (no email roundtrip), either turn off "Confirm email" in
Supabase (Authentication → Sign In → Providers → Email) or create users with
auto-confirm in Authentication → Users.

## Tests

```bash
cd backend  && npm test     # 47 Jest unit tests: validation, CRUD, JWT guard (real ES256 verification), document handling
cd frontend && npm test     # 36 Vitest unit tests: fee status, grade letters, attendance/averages, selectors, API helper
```

Coverage: `cd backend && npm run test:cov`.

## Render deployment (recommended)

A `render.yaml` Blueprint is included — it deploys both services from this repo in one apply:

- **`sala-api-eugg`** — Node web service (the NestJS API). Render appends a suffix when the `render.yaml` name (`sala-api`) is already taken; the live URL is `https://sala-api-eugg.onrender.com`.
- **`sala-management`** — **static site** (the frontend is 100% client-side, so it ships as a CDN-hosted export: never sleeps, no cold starts)

Manual setup instead of the Blueprint:
- **Frontend**: New → **Static Site** → root directory `frontend` → build `npm install && npm run build` → publish directory `out`. Add `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as build-time env vars, plus the four security headers (see `render.yaml`).
- **Backend**: New → **Web Service** → root directory `backend` → build `npm install && npm run build` → start `npm start` → health check `/api/health`. Env vars: `DATABASE_URL`, `SUPABASE_URL`, `CORS_ORIGIN` (the frontend's URL).

1. Push this repo to GitHub (already done: `pisethSe/sala-management`).
2. In [Render](https://dashboard.render.com): **New + → Blueprint** (or manual per above) → connect the repo.
3. Fill the two `sync: false` secrets when prompted:
   - **sala-api → `DATABASE_URL`**: the Supabase session-pooler URL (same as `backend/.env.local`):
     `postgresql://postgres.akcehyzvupivjiwqgclu:<url-encoded-password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`
   - **sala-management → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`**: the publishable key from Supabase → Settings → API.
4. **Apply** → the API health check: `/api/health`.

Notes:
- The services are wired together: the frontend's `NEXT_PUBLIC_API_URL` points at `https://sala-api-eugg.onrender.com` and the API's `CORS_ORIGIN` at `https://sala-management.onrender.com`. If Render renames a service, update the matching value and redeploy. Never point the frontend at `https://sala-api.onrender.com` — that is a different project.
- **Redis is optional**: without `REDIS_URL` the API serves straight from PostgreSQL. To enable caching, create a Render **Key Value** (or Upstash) instance and set `REDIS_URL` on the API.
- The free **API** plan spins down after ~15 min idle — the first request after a nap takes 30–60s. `.github/workflows/keep-alive.yml` pings it every 10 minutes for ~2h45m on a 3-hour schedule (GitHub's cron is best-effort and can start late), and the browser sends a heartbeat while a tab is open. The same job keeps the Supabase project from pausing after 7 days idle. For guaranteed <1s responses, point a free uptime monitor (UptimeRobot, cron-job.org) at `https://sala-api-eugg.onrender.com/api/health`. The static frontend **never sleeps**. GitHub disables scheduled workflows after 60 days without commits; re-enable it in the Actions tab if that happens.

## Environment

- `DATABASE_URL` — Supabase PostgreSQL connection string (Session pooler `:5432` for long-running servers, Transaction pooler `:6543` for serverless). Special characters in the password must be URL-encoded.
- `SUPABASE_URL` — project URL; the backend verifies auth JWTs against its JWKS endpoint.
- `SUPABASE_JWT_SECRET` — optional; only needed for legacy HS256 tokens (projects signing with asymmetric keys don't need it).
- `REDIS_URL` — Redis connection string, e.g. `redis://localhost:6379`.
- `NEXT_PUBLIC_API_URL` — the API base URL the frontend calls; defaults to `http://localhost:3001`.
- `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — the Supabase Auth endpoint and publishable key the frontend signs in with.

All secrets live in git-ignored `.env*local` files. Never commit them.
