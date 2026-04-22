# meetz

Enterprise meeting management platform — Phase 1 MVP.

| Layer | Technology |
|---|---|
| Backend | Go + Fiber v2 |
| Database | Supabase Postgres (or any Postgres 14+) |
| Auth | bcrypt + HS256 JWT issued by the Go API |
| Frontend | React 18 + Vite + TypeScript + Shadcn UI + Tailwind |
| State | Zustand (persisted to localStorage) |
| Forms | React Hook Form + Zod |
| HTTP | Axios (request/response interceptors) |

## Repository layout

```
meetz/
├── backend/                 # Go Fiber API
│   ├── cmd/server/main.go   # entry point
│   ├── internal/
│   │   ├── auth/            # bcrypt + HS256 JWT helpers (+ tests)
│   │   ├── config/          # env loader
│   │   ├── db/              # pgx pool
│   │   ├── handlers/        # auth, meetings, participants, agendas
│   │   ├── middleware/       # RequireAuth (Bearer JWT)
│   │   ├── models/          # User, Meeting, Participant, AgendaItem
│   │   └── routes/          # route registration + CORS
│   └── migrations/
│       └── 001_init.sql     # full schema (users → action_items)
└── frontend/                # Vite React SPA
    └── src/
        ├── components/
        │   ├── layout/      # Shell, Sidebar, Navbar, ProtectedRoute
        │   ├── meeting/     # AgendaEditor, ParticipantInvite
        │   └── ui/          # shadcn primitives
        ├── hooks/           # useMeetings (API wrappers)
        ├── lib/             # axios instance, cn()
        ├── pages/           # auth/, dashboard/, meetings/
        ├── store/           # authStore (Zustand + persist)
        └── types/           # User, Meeting, Participant, AgendaItem …
```

## Quick start

### 1. Provision a database

Any Postgres 14+ works. With Docker:

```bash
docker run -d --name meetz-db \
  -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=meetz \
  -p 5432:5432 postgres:16
```

Or use Supabase: create a project and copy the connection string from
**Project Settings → Database → Connection string (URI)**.

### 2. Run the schema migration

```bash
psql "postgres://postgres:password@localhost:5432/meetz" \
  -f backend/migrations/001_init.sql
```

### 3. Start the backend

```bash
cd backend
cp .env.example .env          # then edit DATABASE_URL and JWT_SECRET
go run ./cmd/server
# → listening on :3000
```

Smoke test:

```bash
curl http://localhost:3000/health
# → {"status":"ok"}
```

### 4. Start the frontend

```bash
cd frontend
cp .env.example .env          # VITE_API_URL=http://localhost:3000
npm install
npm run dev
# → http://localhost:5173
```

### 5. Manual golden-path walkthrough

1. Open `http://localhost:5173/register` — create an account.
2. You're redirected to the dashboard.
3. Click **New meeting**, fill in title / times / invite an email / add agenda rows, submit.
4. Open the created meeting — you see agenda, participants, and RSVP controls.
5. Click **Cancel meeting** (organiser only) — status flips to `cancelled`.
6. Open a new tab in incognito, clear `localStorage` — you're redirected to `/login`.

## API reference (Phase 1)

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /auth/register | — | Register (returns JWT + user) |
| POST | /auth/login | — | Login (returns JWT + user) |
| GET | /health | — | DB ping |
| GET | /meetings | Bearer | List caller's meetings |
| POST | /meetings | Bearer | Create meeting |
| GET | /meetings/:id | Bearer | Get meeting (org or participant) |
| PATCH | /meetings/:id | Bearer | Update meeting (org only) |
| POST | /meetings/:id/cancel | Bearer | Cancel meeting (org only) |
| GET | /meetings/:id/participants | Bearer | List participants |
| POST | /meetings/:id/participants | Bearer | Invite by email (org only) |
| PATCH | /meetings/:id/participants/:pid/rsvp | Bearer | Set own RSVP |
| GET | /meetings/:id/agenda | Bearer | List agenda items |
| POST | /meetings/:id/agenda | Bearer | Add agenda item (org only) |
| PATCH | /agenda/:id | Bearer | Edit agenda item (org only) |
| DELETE | /agenda/:id | Bearer | Delete agenda item (org only) |
| GET | /meetings/:id/notes | Bearer | Fetch the meeting's notes doc (auto-created) |
| WS  | /meetings/:id/notes/ws | `?token=` | Real-time notes channel (broadcast-except-sender) |
| GET | /meetings/:id/action-items | Bearer | List action items |
| POST | /meetings/:id/action-items | Bearer | Create action item |
| PATCH | /action-items/:id | Bearer | Update (org or assignee) |
| DELETE | /action-items/:id | Bearer | Delete (org only) |
| GET | /action-items/mine | Bearer | My open/in-progress items (cross-meeting) |
| GET | /rooms | Bearer | List rooms |
| POST | /rooms | Bearer (admin) | Create room |
| PATCH | /rooms/:id | Bearer (admin) | Update room |
| DELETE | /rooms/:id | Bearer (admin) | Delete room |

## Running tests

```bash
cd backend && go test ./...
```

Auth package: password hashing, JWT sign/parse/expiry/wrong-secret.

## Phase 2 — core features (shipped)

- Real-time collaborative notes via WebSocket hub (`/meetings/:id/notes/ws`)
- Action item tracking — meeting-scoped CRUD + "My action items" on dashboard
- Room booking — admin CRUD + room selector on create + 409 conflict detection
- Calendar view (`/calendar`) powered by react-big-calendar, colour-tinted by status

## Phase 3 — out of scope for this pass

RBAC admin panel, analytics dashboard, meeting recording uploads,
refresh tokens, email notifications, RLS policies.
