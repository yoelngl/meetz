# meetz

Enterprise meeting management platform — Phase 1 MVP.

- **Backend**: Go + Fiber + pgx (Supabase Postgres)
- **Frontend**: React + Vite + TypeScript + Shadcn UI + Tailwind + Zustand + RHF + Zod
- **Auth**: Custom bcrypt + HS256 JWT issued by the Go backend

## Repository layout

```
meetz/
├── backend/    # Go Fiber API
└── frontend/   # Vite React SPA
```

## Quick start

Detailed run instructions are added in step E1 of the plan. Until then:

```bash
# Backend
cd backend
cp .env.example .env   # fill DATABASE_URL and JWT_SECRET
psql "$DATABASE_URL" -f migrations/001_init.sql
go run ./cmd/server    # http://localhost:3000

# Frontend
cd frontend
cp .env.example .env
npm install
npm run dev            # http://localhost:5173
```

See `/root/.claude/plans/enterprise-meeting-application-typed-bunny.md` for the full plan.
