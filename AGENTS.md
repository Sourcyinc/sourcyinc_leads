# AGENTS.md — Reglas para agentes IA y colaboradores

> Este archivo es la **fuente de verdad** sobre cómo trabajar en este repo. Lo lee
> Manus, Claude Code, Cursor, y cualquier otro agente IA que se conecte al repo.
> Los humanos también lo leen — funciona como CONTRIBUTING.

## 0. Read order (al empezar cualquier sesión)
1. **Este archivo** (reglas y patrones).
2. **[docs/BRIEF.md](docs/BRIEF.md)** — visión del producto, decisiones tomadas y
   **"Registro de cambios"** (estado real, hito por hito).
3. **[docs/CONTEXT.md](docs/CONTEXT.md)** — referencia técnica: esquemas de DB,
   APIs, módulos, convenciones de migraciones, integración multi-tenant.
4. **[README.md](README.md)** — setup local del dashboard.
5. (Opcional) **[docs/MVP_OVERVIEW.md](docs/MVP_OVERVIEW.md)** si necesitas el pitch.

Si vas a tocar algo que ya existe, *primero* busca en BRIEF/CONTEXT cómo se hizo
y por qué. **No reinventes patrones que ya están establecidos.**

## 1. Qué es este proyecto

Plataforma SaaS B2B multi-tenant de **lead-generation**. Lee BRIEF.md, sección
"Qué es este proyecto", para el detalle. En tres puntos:

- Base de leads compartida construida sobre **fuentes públicas** (Sunbiz, DFS,
  FLDBPR) que viven en Aurora RDS Postgres.
- Cada tenant (empresa cliente) tiene sus propias **audiencias**, **agentes de
  llamada** (RetellAI) y **runs**, aislados por `tenant_id`.
- Monetización: **bolsas de minutos** vía Stripe; el superadmin fija el precio.

## 2. Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 15 (App Router) + React 19 |
| UI | Tailwind CSS 3.4 (a mano, sin shadcn por ahora) |
| Backend | Next API routes (`runtime = "nodejs"`) |
| DB | Aurora RDS Postgres (`sourcyinc`) — schemas: `auth`, `app`, `sunbiz`, `leadgen` |
| ORM/migraciones | **Prisma** (TODO el DDL pasa por Prisma) |
| Query runtime | Raw `pg` (`lib/db.ts` pool). **No usamos Prisma Client para queries.** |
| Auth | JWT en cookie httpOnly (`jose`) + middleware |
| Voz | RetellAI (`lib/retell.ts`) |
| IA de config | OpenAI (`lib/openai.ts`) |
| Pagos | Stripe Checkout (`lib/stripe.ts`) |
| Validación | `zod` en todos los payloads de API |
| Excel/CSV | `xlsx` (SheetJS) — server only |

## 3. CRITICAL RULES (no negociables)

Estas son reglas duras. Romperlas tira producción o pierde dinero. Si tienes
duda sobre cualquiera, **pregunta antes de actuar**.

### 3.1 Base de datos / migraciones
1. **NUNCA** `prisma migrate dev`, `migrate reset` ni `db push` contra la DB de
   producción. **SOLO** `prisma migrate deploy`.
2. **Toda migración es aditiva**: cero `DROP`, cero `RENAME` destructivo, cero
   `NOT NULL` sobre columnas existentes sin backfill. El patrón seguro está en
   [docs/CONTEXT.md sección "Convención para tablas nuevas"](docs/CONTEXT.md).
3. **Patrón obligatorio** para una tabla/columna nueva:
   ```bash
   # 1. snapshot del schema actual (será el "from")
   cp prisma/schema.prisma _schema_before.tmp.prisma
   # 2. edita prisma/schema.prisma agregando lo nuevo
   # 3. genera la migración SQL
   mkdir -p prisma/migrations/<YYYYMMDDHHMMSS>_<nombre>
   npx prisma migrate diff \
     --from-schema-datamodel _schema_before.tmp.prisma \
     --to-schema-datamodel prisma/schema.prisma \
     --script > prisma/migrations/<...>/migration.sql
   # 4. REVISA el SQL: debe ser solo CREATE / ALTER ... ADD COLUMN / etc. CERO DROPs.
   # 5. (Recomendado) prueba el deploy end-to-end en una DB scratch antes de prod.
   # 6. deploy a prod: npm run db:migrate
   # 7. limpia: rm _schema_before.tmp.prisma
   ```
4. Si necesitas `NOT NULL` con backfill, escribe la migración a mano: `ADD COLUMN`
   nullable → `UPDATE` para rellenar → `ALTER COLUMN ... SET NOT NULL`. Ejemplo
   real: `prisma/migrations/20260528030000_add_tenancy/migration.sql`.
5. **No edites migraciones ya aplicadas**. Solo añade nuevas.
6. Si introduces vistas, triggers o columnas generadas: añádelas como SQL crudo
   *al final* de tu migration.sql; Prisma no las modela pero las respeta.

### 3.2 Aislamiento multi-tenant
Cada query a tablas `app.*` (`saved_segments`, `call_agents`, `call_runs`,
`call_results`, `minute_ledger`, `settings`) **DEBE** filtrar por `tenant_id`:

- `GET/PATCH/DELETE`: `WHERE tenant_id = $N` con el tenant de la sesión.
- `POST`/`INSERT`: incluir `tenant_id` en las columnas insertadas.
- Si no haces esto, expones datos cruzados entre clientes. Es un bug crítico.

**Excepciones explícitas (datos compartidos, no por tenant):** las tablas en
`sunbiz`, `leadgen` (incluido `licensee_leads` de DFS y `fldbpr_licensees`) son
**la base de leads pública** — se comparten entre todos los tenants. No tienen
`tenant_id` por diseño. Las audiencias guardadas por cada tenant filtran sobre
estas tablas compartidas.

### 3.3 RetellAI
La app **solo crea y edita** agentes que ella misma creó (los que tienen su
`retell_agent_id` guardado en `app.call_agents`). **NUNCA**:
- listar todos los agentes de RetellAI con `list-agents`,
- editar/borrar un `agent_id` que no esté en `app.call_agents`,
- correr scripts que iteren agentes de RetellAI sin filtrar por la DB local.

El usuario tiene agentes propios en su cuenta de RetellAI (fuera de la app); la
app no debe tocarlos. Ver `app.call_agents.retell_agent_id` y `retell_llm_id`.

### 3.4 Llamadas de prueba
En modo demo, **todas las llamadas salientes van al `test_phone` del run**, no a
los teléfonos reales de los leads. Razón: compliance (TCPA) y costos. La lógica
de "test mode" está en `api/call-runs/route.ts`. No la cambies sin discutir.

### 3.5 Secretos
- **NUNCA** commitear `.env`, `.env.local`, `.env.production`.
- **NUNCA** poner valores reales en `.env.example` — solo placeholders.
- **NUNCA** loguear API keys ni tokens ni el password de la DB.
- Los clientes de APIs externas (Retell, OpenAI, Stripe) viven en `lib/*.ts` que
  son **server-only** — no los importes desde componentes `"use client"`.

### 3.6 Tenants internos vs facturables
`auth.tenants.is_internal = true` significa **unmetered** (no se le cobra
minutos, no se aplican límites de saldo). Sourcy es internal. Si añades lógica
de billing, respeta el flag (`isTenantInternal()` en `lib/billing.ts`).

## 4. Arquitectura de alto nivel

```
src/
├── app/                              Next.js App Router
│   ├── (app)/                        Layout protegido (middleware exige login)
│   │   ├── layout.tsx                Header + Sidebar
│   │   ├── dashboard/                /dashboard (Leads)
│   │   ├── overview/                 /overview (KPIs)
│   │   ├── audiences/                /audiences
│   │   ├── agents/                   /agents y /agents/[id]
│   │   ├── runs/[id]/                /runs/[id]
│   │   ├── billing/                  /billing
│   │   ├── admin/                    /admin (solo superadmin)
│   │   ├── team/                     /team (admin)
│   │   └── data-sources/             /data-sources/* (solo superadmin)
│   ├── login/                        Página de login pública
│   ├── page.tsx                      Redirige a /dashboard o /login
│   └── api/                          Rutas API (runtime nodejs)
│       ├── auth/{login,logout,me}
│       ├── leads/                    Lista normalizada multi-fuente
│       ├── categories/               Categorías DFS (para filtro)
│       ├── segments/                 Audiencias (scoped por tenant)
│       ├── call-agents/              CRUD agentes (scoped)
│       ├── call-runs/                Runs + results + refresh (scoped)
│       ├── agent-assist/             IA: generate config
│       ├── billing/{checkout,confirm}
│       ├── admin/{tenants,settings}  superadmin
│       ├── team/users                admin
│       └── data-sources/fldbpr/...   superadmin (categorías GET abierta)
├── components/                       React components (Pascal.tsx; "use client" si interactivos)
├── lib/                              Helpers server-only y tipos compartidos
│   ├── db.ts                         pg pool (raw queries)
│   ├── auth.ts                       JWT sign/verify
│   ├── session.ts                    getSession / getTenantId
│   ├── users.ts                      auth.users helpers
│   ├── query.ts                      buildSunbizSql / buildDfsSql / buildFldbprSql + tipos NormalizedLead/Filters
│   ├── segments.ts, callAgents.ts    zod + tipos
│   ├── overview.ts                   KPIs
│   ├── retell.ts, openai.ts, stripe.ts, billing.ts
│   ├── fldbpr/                       parser FLDBPR (xlsx) + upsert
│   └── agentTemplates.ts             plantillas por industria
├── middleware.ts                     Auth en todas las rutas no públicas
└── (otros)
prisma/
├── schema.prisma                     Todo modelado (4 schemas)
└── migrations/                       Una carpeta por migración; NO modificar las viejas
scripts/                              Scripts ad-hoc (create-admin.ts; _*.js gitignored)
docs/                                 BRIEF.md / CONTEXT.md / MVP_OVERVIEW.md
```

## 5. Estilo y convenciones

- **TypeScript estricto.** Si añades una nueva dependencia, asegúrate que sus tipos
  son aceptables.
- **Sin emojis en código ni UI** salvo que el usuario lo pida explícitamente.
- **Comentarios solo cuando el "por qué" no es obvio** del nombre. Nada de
  comentarios "describing what".
- **Validación de inputs en API**: siempre `zod` con `safeParse` y mensajes claros.
- **Errores en API**: `NextResponse.json({ error: "..." }, { status: NNN })`. Nunca
  exponer stack traces ni mensajes de Postgres crudos al cliente; loguéalos en
  consola y devuelve un mensaje limpio.
- **Naming**: archivos kebab-case si no son componentes; componentes React en
  PascalCase. Helpers de `lib/` en camelCase.
- **No introducir librerías nuevas sin discutirlo.** El usuario revisa.
- **No usar Prisma Client** para queries. Usamos `pg` directamente vía
  `lib/db.ts` `query<T>()`. Prisma solo para migraciones.
- **Server vs client**: cualquier archivo que importe `lib/db.ts`, `lib/retell.ts`,
  `lib/stripe.ts`, `lib/openai.ts`, `lib/fldbpr/*` o use `process.env.*_KEY`
  es server-only. Componentes con `"use client"` se comunican con el server via
  rutas API (`fetch('/api/...')`).
- **Idempotencia en operaciones con dinero o efectos externos**: revisar
  `creditMinutes` (idempotente por `stripe_session_id`) y `debitForCall`
  (idempotente por `call_results.billed_seconds`) como referencia.

## 6. Cómo añadir cosas (recetas)

### 6.1 Nueva tabla o columna
Sigue el patrón de la sección 3.1. Después actualiza `docs/CONTEXT.md` con el
nuevo modelo y añade una entrada al "Registro de cambios" en `docs/BRIEF.md`.

### 6.2 Nueva ruta API
1. Crea `src/app/api/<...>/route.ts` con `export const runtime = "nodejs"`.
2. Valida body/query con zod.
3. Si la ruta lee/escribe `app.*`, llama a `getTenantId()` y filtra/setea
   `tenant_id`.
4. Si la ruta solo es para roles específicos, llama a `getSession()` y verifica
   `session.role`.

### 6.3 Nueva página
1. Server component en `src/app/(app)/<ruta>/page.tsx` con
   `export const dynamic = "force-dynamic"`.
2. Si requiere un rol, `getSession()` + `redirect("/dashboard")` si no aplica.
3. Componente cliente (`use client`) aparte si necesitas interactividad.

### 6.4 Nuevo módulo
1. Lee módulos existentes para copiar el patrón (Billing es bueno: DB → lib →
   API → UI → docs).
2. Crea: schema + migración aditiva → `lib/<modulo>.ts` (zod + helpers) →
   `app/api/<modulo>/...` → componentes UI → enlace en Sidebar (con role gate si
   aplica) → entrada en BRIEF "Registro de cambios" y sección en CONTEXT.

### 6.5 Nuevo parser FLDBPR (otra industria)
1. Pide al usuario un archivo de muestra.
2. Crea `src/lib/fldbpr/parsers/<slug>.ts` con la función que mapea columnas a
   `LicenseeRow` (ver `parsers/hr.ts` como ejemplo).
3. Regístrala en `parsers/index.ts` con un `parser_id` único (ej.
   `cosmetology_v1`).
4. Actualiza el registro de la categoría en DB (UPDATE
   `leadgen.fldbpr_categories SET parser_id = 'cosmetology_v1' WHERE
   normalized_name = '...'`) — esto va en una migración o se hace una vez por
   SQL manual; mejor en una migración con un INSERT/UPDATE explícito.

## 7. Mapa de módulos existentes (lectura rápida)

| Módulo | Archivos clave |
|---|---|
| Leads multi-fuente | `lib/query.ts`, `app/api/leads/route.ts`, `components/{SourceTabs,FiltersBar,LeadsTable}.tsx` |
| Overview / Analytics | `lib/overview.ts`, `app/(app)/overview/page.tsx` |
| Audiences | `lib/segments.ts`, `app/api/segments/**`, `components/{AudiencesList,SaveAudienceButton}.tsx` |
| Call Agent (Retell + IA) | `lib/{retell,openai,callAgents,agentTemplates}.ts`, `app/api/{call-agents,call-runs,agent-assist}/**`, `components/{AgentsManager,RunLauncher,RunResults}.tsx` |
| Billing (Stripe) | `lib/{stripe,billing}.ts`, `app/api/billing/**`, `app/api/admin/settings/route.ts`, `components/BillingPanel.tsx` |
| Multi-tenancy | `lib/{auth,session,users}.ts`, `middleware.ts`, `app/api/{admin/tenants,team/users}/**`, `components/{AdminPanel,TeamPanel}.tsx` |
| Data Sources / FLDBPR | `lib/fldbpr/**`, `app/api/data-sources/fldbpr/**`, `components/Fldbpr*.tsx` |

## 8. Colaboración (ramas, PRs)

- **`main`** es la rama de producción. Solo se mergea desde PR aprobado.
- **No se hace push directo a `main`**. Trabaja en una **rama feature** por tarea.
- Convención de nombres: `feature/<descripcion-corta>`, `fix/<descripcion>`,
  `chore/<descripcion>`.
- Cuando crees una PR:
  - Título descriptivo (no "wip", no "cambios").
  - Body con: **qué cambia**, **por qué**, **migraciones aplicadas** (si las hay,
    confirma que son aditivas), **cómo probarlo**, y **breaking changes** si los hay.
  - Marca explícitamente si tocaste DB schema, auth, billing o RetellAI — son
    áreas sensibles.
- **Checklist antes de abrir PR**:
  1. `npx tsc --noEmit -p tsconfig.json` (typecheck) — debe pasar.
  2. `npm run lint` — debe pasar (o explica por qué los warnings son aceptables).
  3. Si añadiste migración: `prisma migrate diff` muestra **0 DROPs**.
  4. Si tocaste rutas `app.*`: confirmé manualmente que todas filtran por
     `tenant_id`.
  5. Si tocaste UI: probado en navegador localmente con datos reales.
  6. **Actualicé `docs/BRIEF.md`** (Registro de cambios) y `docs/CONTEXT.md` si
     introduje patrones nuevos.

## 9. Qué NO tocar (sin discutirlo)

- `prisma/migrations/0_init/` — es el baseline; reescribirlo rompe la cadena.
- Migraciones ya commiteadas — solo se añaden, no se editan.
- `auth.users` y `auth.tenants` (schema y datos) — son la columna vertebral de la
  app. Cambios = riesgo alto.
- La lógica de `isTenantInternal` y enforcement de saldo en `call-runs` POST y
  `refresh` — toca dinero.
- `lib/retell.ts` `createAgent`/`updateAgent`/`createPhoneCall` — solo opera sobre
  agentes propios de la app (ver regla 3.3).
- `middleware.ts` — el gate de auth. Si lo tocas, valida que `tenant_id` y `role`
  siguen verificándose.

## 10. Variables de entorno

Lee `.env.example` para la lista completa. Resumen:

| Var | Para qué | Quién la usa |
|---|---|---|
| `DB_*`, `DATABASE_URL` | Aurora Postgres | `lib/db.ts`, Prisma |
| `JWT_SECRET`, `JWT_TTL_SECONDS` | Auth | `lib/auth.ts` |
| `RETELL_API_KEY`, `RETELL_FROM_NUMBER` | Voz | `lib/retell.ts` |
| `API_KEY_GPT`, `GPT_MODEL` (opcional) | IA de config | `lib/openai.ts` |
| `STRIPE_SECRET_KEY` (modo test) | Billing | `lib/stripe.ts` |

Para desarrollar necesitas TODAS las que correspondan a los módulos que vas a
tocar. Si solo trabajas en UI, `DB_*` + `JWT_SECRET` suelen alcanzar.

## 11. Setup local rápido

```bash
npm install
cp .env.example .env.local         # y llena los valores REALES (no commits)
npm run db:generate                # genera Prisma Client (necesario aunque usemos pg)
npm run db:migrate                 # aplica migraciones pendientes a TU DB de dev
npm run create-admin               # crea un usuario superadmin para login
npm run dev                        # localhost:3001
```

Detalle más extenso en `README.md`.

## 12. Cuando termines tu tarea

- Mueve la entrada del changelog de **🔜 Próximo** a **✅** en `docs/BRIEF.md`.
- Si añadiste documentación nueva, también añádela al índice de `docs/CONTEXT.md`.
- Confirma que `.env.example` cubre cualquier variable nueva que metas.

---

*Última revisión: 2026-06-03 — cualquier cambio significativo en patrones debe
reflejarse aquí.*
