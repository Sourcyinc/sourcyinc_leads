# Sourcy Leads — Dashboard

Next.js 15 + Tailwind dashboard backed by Aurora RDS Postgres (`sourcyinc` database).
Multi-source Florida lead platform (Sunbiz + DFS + FLDBPR), audiences, RetellAI
call agents, Stripe-billed minute bundles, multi-tenant.

> **Antes de empezar a programar, lee:**
> 1. **[AGENTS.md](AGENTS.md)** — reglas duras, patrones de migración, qué tocar y qué no.
> 2. **[docs/BRIEF.md](docs/BRIEF.md)** — visión + changelog completo del producto.
> 3. **[docs/CONTEXT.md](docs/CONTEXT.md)** — referencia técnica (esquemas DB, APIs, módulos).
>
> Esto aplica para humanos **y** para agentes IA (Manus, Claude Code, Cursor, …).
> `AGENTS.md` es la fuente de verdad de cómo se contribuye al repo.

## Stack

- Next.js 15 (app router) + React 19
- Tailwind CSS 3.4
- Postgres via `pg` (raw queries for the dashboard runtime)
- Prisma 6 (multi-schema, migrations only — for the `leadgen` schema)
- JWT in `httpOnly` cookie via `jose`
- Password hashing via `bcryptjs`
- Input validation via `zod`

## Database layout

The Aurora `sourcyinc` database holds three schemas, **all managed by Prisma**
(single source of truth):

| Schema    | Purpose                          | Managed by |
|-----------|----------------------------------|------------|
| `sunbiz`  | Florida corp registrations + emails | Prisma migrations |
| `auth`    | Dashboard users (login)          | Prisma migrations |
| `leadgen` | DFS licensee leads (from sourcy-license repo) | Prisma migrations |

> **Adopted Prisma for the whole DB (2026-05-27).** `sunbiz` and `auth` were
> originally created by hand (raw SQL in [`../sql/`](../sql/), now legacy) and
> already hold millions of rows; `leadgen` started with Prisma. They were
> consolidated into a single baseline migration `prisma/migrations/0_init`
> that represents the entire current DB. On a fresh database `prisma migrate
> deploy` recreates everything; production was baselined non-destructively
> (`migrate resolve --applied 0_init`, no DDL run). **From now on, every new
> table/change goes through Prisma** — never edit the DB by hand again.
>
> Objects Prisma can't model (the `updated_at` triggers, the `sunbiz.emails`
> generated column `email_lower`, partial/expression indexes, and the three
> `leadgen` views) live as raw SQL inside `0_init` and are ignored by Prisma's
> diffing — so they don't cause drift. Views are queried via raw `pg`, not
> Prisma Client.

## Prerequisites

- Node.js 20.6+
- Access to the Aurora RDS Postgres `sourcyinc` database

## Setup

```bash
cd clients/sourcy_leads/dashboard

# Install (runs `prisma generate` via postinstall)
npm install

# Configure
cp .env.example .env.local
# Edit .env.local with your DB credentials, DATABASE_URL, and JWT_SECRET

# Create everything (auth + sunbiz + leadgen schemas, tables, views) on a fresh DB
npm run db:migrate

# Create the first admin
npm run create-admin
# (prompts for email, password, name)

# Run
npm run dev
# → http://localhost:3001
```

## Database migrations (Prisma)

Source of truth: [`prisma/schema.prisma`](prisma/schema.prisma). Migrations live
in `prisma/migrations/` and are tracked in git. The whole DB (all three schemas)
is captured by the baseline `0_init`.

### Fresh database (or first time)

```bash
npm run db:migrate
```

Runs `prisma migrate deploy` → applies `0_init`, creating the `auth`, `sunbiz`
and `leadgen` schemas with all their tables, indexes, FKs, the `updated_at`
triggers, the `sunbiz.emails.email_lower` generated column, and the three
`leadgen` views (`v_leads_full`, `v_batch_summary`, `v_category_totals`).

### Existing database already populated (baseline)

If the database already has the tables (e.g. **production**, created before
Prisma adoption), **do not** run `db:migrate` — it would try to run DDL on
existing objects. Mark the baseline as already applied so Prisma records it
without running any DDL:

```bash
npm run db:resolve:baseline   # marks 0_init as applied
```

Future migrations then pick up cleanly. (This is exactly how production was
baselined on 2026-05-27.)

### Creating a new migration during development

```bash
npm run db:migrate:dev -- --name describe_change
```

Prisma diffs the schema, generates the SQL into a new folder under
`prisma/migrations/`, and applies it.

### Inspecting data

```bash
npm run db:studio
# → http://localhost:5555
```

Prisma Studio is read-only browse + edit UI over the `leadgen` schema. Useful
for sanity checks; not exposed to dashboard users.

### Regenerating the Prisma Client

```bash
npm run db:generate
```

Already runs automatically via `postinstall`. Re-run if you edit
`schema.prisma` without creating a migration.

### Sister project: `clients/sourcy-license/`

The colleague's import scripts (`import:dfs`, `import:dfs:folder`) live there
and write into the same `leadgen` tables. They expect their own `.env` with
`DATABASE_URL` pointing at the **same** Aurora cluster. The dashboard does not
run those scripts — it only queries the resulting data.

## Env vars

| Var               | Description                                              |
|-------------------|----------------------------------------------------------|
| `DB_HOST`         | Aurora host (cluster endpoint)                           |
| `DB_PORT`         | Defaults to 5432                                          |
| `DB_USER`         | Postgres user                                            |
| `DB_PASS`         | Postgres password                                        |
| `DB_NAME`         | `sourcyinc`                                              |
| `DB_SSL`          | `true` (default) or `false`                              |
| `JWT_SECRET`      | 24+ chars; `openssl rand -base64 48` is a good source    |
| `JWT_TTL_SECONDS` | Session lifetime in seconds (default 604800 = 7d)        |

## Routes

- `GET /` → redirects to `/dashboard` (or `/login` if not authenticated)
- `GET /login` → email + password form
- `GET /dashboard` → leads list with filters + pagination (auth required)

## API

- `POST /api/auth/login` — `{ email, password }` → sets cookie
- `POST /api/auth/logout` — clears cookie
- `GET  /api/auth/me` — current user from cookie
- `GET  /api/leads?<filters>&cursor=&limit=` — paginated list

### Leads query params

All optional:

- `search` (ILIKE on `company_name`)
- `entity_type` — LLC, PROFIT_CORP, NON_PROFIT_CORP, FOREIGN, …
- `status` — A (active), I (inactive)
- `principal_city`, `principal_state`, `principal_zip`
- `source_year` — single integer
- `filing_date_from`, `filing_date_to` — YYYY-MM-DD
- `industry`
- `has_phone` — `true` / `false`
- `has_email` — `true` / `false`
- `cursor` — last `document_number` from previous page
- `limit` — default 50, max 200

Response shape:

```json
{ "items": [...], "cursor": "L26000275930", "hasMore": true }
```

## How auth works

1. User submits `/api/auth/login` with email + password.
2. Server compares `bcrypt(password)` against `auth.users.password_hash`.
3. On success, server signs a JWT (`jose`, HS256) and sets it as an httpOnly
   cookie `sourcy_auth`.
4. `src/middleware.ts` verifies the cookie on every request other than
   `/login` and `/api/auth/login`. Missing or invalid → redirect to `/login`
   (or 401 on `/api/*`).

## How pagination works

Keyset pagination on the primary key `document_number` (ASC). Each page
fetches `limit + 1` rows. If the extra row exists, `hasMore: true` and the
cursor is the last visible row's `document_number`.

The client component keeps a cursor stack so "Previous" walks back through
visited pages. The stack is lost on hard reload — initial load always
starts at page 1 with current filters.

## Project layout

```
clients/sourcy_leads/
├── sql/
│   ├── 001_init_schema.sql      (sunbiz)
│   ├── 002_auth_schema.sql      (auth)
│   └── 003_emails_schema.sql    (sunbiz emails)
└── dashboard/
    ├── package.json
    ├── next.config.ts
    ├── tailwind.config.ts
    ├── postcss.config.mjs
    ├── tsconfig.json
    ├── .env.example
    ├── prisma/                  (leadgen schema only)
    │   ├── schema.prisma
    │   └── migrations/
    │       ├── migration_lock.toml
    │       ├── 20260526150000_init_leadgen/migration.sql
    │       └── 20260526150100_leadgen_views/migration.sql
    ├── scripts/
    │   └── create-admin.ts
    └── src/
        ├── middleware.ts
        ├── app/
        │   ├── layout.tsx
        │   ├── globals.css
        │   ├── page.tsx
        │   ├── login/page.tsx
        │   ├── (app)/
        │   │   ├── layout.tsx           (protected layout w/ header)
        │   │   └── dashboard/page.tsx
        │   └── api/
        │       ├── auth/
        │       │   ├── login/route.ts
        │       │   ├── logout/route.ts
        │       │   └── me/route.ts
        │       └── leads/route.ts
        ├── lib/
        │   ├── db.ts        (pg pool)
        │   ├── auth.ts      (JWT sign/verify, cookie name)
        │   ├── users.ts     (lookup, hash, verify, upsert)
        │   └── query.ts     (filters schema, leads SQL builder)
        └── components/
            ├── Header.tsx
            ├── LoginForm.tsx
            ├── FiltersBar.tsx
            └── LeadsTable.tsx
```
