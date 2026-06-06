# Sourcy Leads — CONTEXT (referencia técnica)

Referencia para retomar el trabajo rápido. Complementa a [BRIEF.md](BRIEF.md).

## Base de datos

- Aurora RDS Postgres, base **`sourcyinc`**. Tres schemas, **todos gestionados
  por Prisma** (fuente de verdad única):

| Schema    | Contenido                         | Gestionado por |
|-----------|-----------------------------------|----------------|
| `sunbiz`  | Empresas FL + emails (fuente Sunbiz) | Migraciones Prisma |
| `auth`    | Tenants + usuarios del dashboard (login) | Migraciones Prisma |
| `leadgen` | Leads DFS con licencia (fuente DFS) | Migraciones Prisma |
| `app`     | Datos de la app SaaS: `saved_segments` (audiencias) | Migraciones Prisma |

El dashboard **consulta** con `pg` (queries crudas en runtime); **Prisma se usa
para migraciones de toda la DB** (no para queries).

### Adopción de Prisma para toda la DB (2026-05-27)

`sunbiz` y `auth` se crearon a mano (SQL crudo, ya con millones de filas);
`leadgen` nació con Prisma. Se consolidó todo en un **baseline único**
[`dashboard/prisma/migrations/0_init`](dashboard/prisma/migrations/0_init/migration.sql),
generado a partir del DDL real que construyó prod (los [sql/](sql/) + las
migraciones originales de leadgen).

- **Entorno nuevo:** `npm run db:migrate` (`prisma migrate deploy`) crea TODO.
- **Prod (ya poblada):** se baseline-ó sin ejecutar DDL: se limpiaron las 2
  filas viejas de `public._prisma_migrations` y `npm run db:resolve:baseline`
  (`migrate resolve --applied 0_init`). Verificado: `migrate status` al día y
  drift-check vacío.
- **`schema.prisma`** se regeneró con `prisma db pull` (introspección de prod) →
  *drift-free*. Lo que Prisma no modela (triggers `updated_at`, columna generada
  `sunbiz.emails.email_lower`, índices parciales/de expresión, vistas leadgen)
  vive como SQL crudo dentro de `0_init` y Prisma lo ignora en sus diffs.
- **REGLA:** de aquí en adelante **toda tabla/cambio de schema pasa SOLO por
  Prisma** (`db:migrate:dev` en dev → `db:migrate` deploy). Nunca editar la DB a
  mano. Para vistas/triggers nuevos: `migrate dev --create-only` + SQL a mano.
- Modelos `leadgen` mantienen nombres PascalCase; `sunbiz`/`auth` quedaron con
  nombres basados en tabla (no usamos Prisma Client para queries; embellecer es
  follow-up seguro).

## Modelo de datos por fuente

### Sunbiz — `sunbiz.companies` (lo que el dashboard muestra hoy)
PK `document_number` (texto). Campos relevantes:
`entity_type`, `company_name`, `status` (A/I), `filing_type`, `filing_date`,
`mailing_*`, `principal_address/city/state/zip`, `phone`, `email`, `website`,
`industry`, `naics_code`, `enriched`, `source_file`, `source_year`,
`extracted_at`. Paginación keyset por `document_number ASC`.

### DFS — `leadgen.licensee_leads` (a integrar)
PK `id` (bigint). Vista lista para consultar: **`leadgen.v_leads_full`** (ya hace
JOIN con la categoría). Campos:
`license_name`, `license_number`, `npn_number`, `business_address`,
`business_city`, `state_code`, `zip_code`, `business_county`, `email`,
`business_phone`, `category_id` → `category_name`/`category_normalized_name`,
`first_seen_at`, `last_seen_at`, `updated_at`.
Dedup por `(license_number, category_id)`. Sin entity_type/status/filing_date/
website/industry/naics.

Catálogos / apoyo en `leadgen`:
- `license_categories` (id, name, normalized_name) — el **segmento** del lead DFS.
- `import_batches` — cada importación (archivo, fechas filtro, conteos, status).
- Vistas: `v_leads_full`, `v_batch_summary`, `v_category_totals`.

## Mapeo a un modelo común (para unificar en el dashboard)

| Concepto        | Sunbiz (`companies`)        | DFS (`licensee_leads` / `v_leads_full`) |
|-----------------|-----------------------------|------------------------------------------|
| ID nativo       | `document_number`           | `id`                                     |
| Fuente          | `'sunbiz'`                  | `'dfs'`                                  |
| Nombre          | `company_name`              | `license_name`                           |
| Segmento/categoría | `industry` / `entity_type` | `category_name`                          |
| Tipo de entidad | `entity_type`               | — (no aplica)                            |
| Estado registro | `status` (A/I)              | — (no aplica)                            |
| Dirección       | `principal_address`         | `business_address`                       |
| Ciudad          | `principal_city`            | `business_city`                          |
| Estado (US)     | `principal_state`           | `state_code`                             |
| ZIP             | `principal_zip`             | `zip_code`                               |
| Condado         | — (no aplica)               | `business_county`                        |
| Teléfono        | `phone`                     | `business_phone`                         |
| Email           | `email`                     | `email`                                  |
| Web             | `website`                   | — (no aplica)                            |
| Identificadores | `naics_code`                | `license_number`, `npn_number`           |
| Fecha           | `filing_date`, `source_year`| `first_seen_at` / `last_seen_at`         |

Campos comunes seguros para filtros transversales: **nombre, ciudad, estado,
zip, teléfono, email** (+ búsqueda por texto). Filtros específicos de cada
fuente: Sunbiz → entity_type/status/industry/filing_date; DFS → category/county.

## Archivos clave del dashboard

- API leads: [dashboard/src/app/api/leads/route.ts](dashboard/src/app/api/leads/route.ts)
- Builder SQL + tipos + zod de filtros: [dashboard/src/lib/query.ts](dashboard/src/lib/query.ts)
- Pool pg: [dashboard/src/lib/db.ts](dashboard/src/lib/db.ts)
- Tabla (UI): [dashboard/src/components/LeadsTable.tsx](dashboard/src/components/LeadsTable.tsx)
- Filtros (UI): [dashboard/src/components/FiltersBar.tsx](dashboard/src/components/FiltersBar.tsx)
- Página: [dashboard/src/app/(app)/dashboard/page.tsx](dashboard/src/app/(app)/dashboard/page.tsx)
- Auth (JWT/cookie): [dashboard/src/lib/auth.ts](dashboard/src/lib/auth.ts), [dashboard/src/middleware.ts](dashboard/src/middleware.ts)

Hoy: `route.ts` → `buildLeadsListSql()` consulta **solo `sunbiz.companies`** y
devuelve `{ items, cursor, hasMore }`. `LeadRow` tiene la forma de Sunbiz.

## Contrato de la API (implementado — multi-fuente)

`GET /api/leads` → `{ items: NormalizedLead[], cursor: string|null, hasMore }`

Parámetros (zod en `lib/query.ts` → `ListQuerySchema`):
- `source` = `all` (default) | `sunbiz` | `dfs`.
- Comunes: `search`, `city`, `state`, `zip`, `has_phone`, `has_email`.
- Sunbiz: `entity_type`, `status`, `industry`, `source_year`,
  `filing_date_from`, `filing_date_to`.
- DFS: `category` (= `normalized_name`), `county`.
- `cursor` (token opaco, base64url), `limit` (1–200, default 50).

`NormalizedLead`: forma común a ambas fuentes (`source`, `lead_uid`,
`native_id`, `name`, `segment`, `entity_type`, `status`, `filing_date`,
`address`, `city`, `state`, `zip`, `county`, `phone`, `email`, `website`,
`naics_code`, `license_number`, `npn_number`, `source_file`, `source_year`).
Campos que no aplican a una fuente vienen `null`.

**Paginación:**
- `sunbiz` → keyset por `document_number`. `dfs` → keyset por `id`.
- `all` → secuencial: primero DFS (hasta agotar), luego Sunbiz. El token opaco
  guarda en qué fuente va y su `native_id`. (Orden: todos los DFS y luego
  Sunbiz; si se quiere intercalado por nombre, es mejora futura — implica cursor
  compuesto por `name`.)

`GET /api/categories` → `{ categories: [{ name, normalized_name, total_leads }] }`
(de `leadgen.v_category_totals`, solo con `total_leads > 0`).

**UI:** `SourceTabs` cambia `?source=`; `FiltersBar` muestra filtros según fuente
(carga categorías de `/api/categories` solo en DFS); `LeadsTable` cambia columnas
y usa `lead_uid` como key + el `cursor` opaco para paginar.

Para ver categorías/conteos reales en SQL:
`SELECT * FROM leadgen.v_category_totals ORDER BY total_leads DESC;`

## Módulo Audiences / Segments (SaaS)

Audiencia = combinación guardada de `source` + filtros. Tabla `app.saved_segments`
(`id`, `name`, `source`, `filters` jsonb, `created_by_id`, timestamps).

API (protegida por middleware):
- `GET /api/segments` → `{ items: SavedSegment[] }`.
- `POST /api/segments` → body `{ name, source, filters }`; guarda `created_by_id`
  desde la sesión (`sub`). Devuelve el segmento creado (201).
- `DELETE /api/segments/[id]`.

Helpers en [`src/lib/segments.ts`](dashboard/src/lib/segments.ts) (`CreateSegmentSchema`,
`SavedSegment`, `segmentToQuery`). Sesión server-side: [`src/lib/session.ts`](dashboard/src/lib/session.ts).

UI: sidebar [`Sidebar.tsx`](dashboard/src/components/Sidebar.tsx) (Leads /
Audiences; Overview "soon") en [`(app)/layout.tsx`]; página
[`(app)/audiences/page.tsx`] con [`AudiencesList.tsx`] (listar/aplicar/borrar);
botón [`SaveAudienceButton.tsx`] en Leads guarda los filtros actuales. "Apply"
reconstruye `/dashboard?<query>` vía `segmentToQuery`.

## Módulo Overview / Analytics

Página [`(app)/overview/page.tsx`] (server component, datos directos vía `pg`,
sin API route). Lógica en [`src/lib/overview.ts`](dashboard/src/lib/overview.ts).
Diseñado para ser barato en prod:
- Sunbiz (millones) → **estimación** `pg_class.reltuples` (instantáneo, se muestra "≈").
- DFS (pequeño) → conteos exactos, `GROUP BY`, `FILTER`.
KPIs por fuente, desglose por categoría DFS (`v_category_totals`), contactabilidad
(% email/phone) e imports recientes (`v_batch_summary`). ~0.5s total. Enlace en
el `Sidebar` (Overview / Leads / Audiences).

## Módulo Call Agent (RetellAI)

Configura agentes que **viven en RetellAI** y califican leads por llamada.

**Env (`.env.local`, solo server):** `RETELL_API_KEY`, `RETELL_FROM_NUMBER` (E.164),
`API_KEY_GPT` (OpenAI, para el asistente), `GPT_MODEL` (opcional, def `gpt-4o`).

**Tablas (`app`):** `call_agents` (config + `retell_llm_id`/`retell_agent_id`/
`retell_kb_id` + `knowledge_base` texto), `call_runs` (run contra audiencia),
`call_results` (resultado por lead: status, qualification_score, interest_level,
qualified, summary, transcript, recording_url, duración, cost_cents).

**lib:** [`src/lib/retell.ts`](dashboard/src/lib/retell.ts) — cliente
(createRetellLlm, createAgent, **createKnowledgeBase** [multipart], updateRetellLlm,
updateAgent, createPhoneCall, getCall, deleteKnowledgeBase) + `buildPrompt` +
`QUALIFICATION_ANALYSIS` (post_call_analysis_data: qualification_score/interest_level/
qualified). [`src/lib/callAgents.ts`](dashboard/src/lib/callAgents.ts) — zod + tipos.

**API:** `/api/call-agents` (GET, POST crea KB?+LLM+agente reales), `/[id]`
(GET, PATCH editar [update LLM+agent, recrea KB si cambió], DELETE [solo borra
nuestra fila]). `/api/call-runs` (POST resuelve leads con teléfono + dispara
`create-phone-call` al **test phone**; GET lista por agentId), `/[id]` (run+results),
`/[id]/refresh` (polling `get-call`).

**UI:** `/agents` (`AgentsManager`: wizard crear/editar), `/agents/[id]`
(`RunLauncher`: "Test your agent" — audiencia + nº leads + test phone),
`/runs/[id]` (`RunResults`: tabla + auto-poll + filas expandibles con `custom_data`
y transcript). Sidebar: "Call Agents".

**v2 (config avanzada del agente):**
- **Prompt completo editable** = `general_prompt` (campo `prompt`); si está, `buildPrompt`
  lo usa tal cual (con `{{lead_name}}`/`{{business_name}}`). Si no, compone (fallback).
- **Plantillas por industria** en `lib/agentTemplates.ts` (PEO/HR, Insurance, Real
  Estate, Solar, Blank) → pre-llenan prompt/questions/customFields en el wizard.
- **Custom fields** (`call_agents.custom_fields`): el usuario define qué extraer.
  `analysisFields()` = [score/interest/qualified por defecto] + custom → se mandan
  como `post_call_analysis_data`. El refresh guarda todo en `call_results.custom_data`.
- **Asistente IA**: `lib/openai.ts` (`generateAgentConfig` brief→config,
  `suggestField`) + `POST /api/agent-assist` + botón "Generate with AI" en el wizard.
- **Solo DFS es llamable** (Sunbiz sin teléfonos): la API de runs falla con mensaje
  claro si una audiencia resuelve 0 leads con teléfono.

**Reglas/notas:**
- ⚠️ La app **crea y edita SUS** agentes (los de `app.call_agents`); **nunca**
  lista/edita/borra los OTROS agentes del usuario en RetellAI. Ver memoria
  `feedback-retell-agents`.
- Demo: `to_number` SIEMPRE = test phone (no se llama a leads reales). Usar 1-2
  leads para que no se solapen llamadas en la misma línea.
- Resultados en localhost vía **polling** (`get-call`); webhooks (URL pública) = futuro.
- Teléfonos de leads en formato US display; para llamar a leads REALES habrá que
  normalizar a **E.164** (pendiente, fuera del demo).
- ⚠️ **Solo DFS es llamable hoy:** `sunbiz.companies.phone` está VACÍO (columna
  "enrichment-ready", 0 filas con teléfono); `leadgen` sí tiene teléfonos (~3022).
  Por eso un run requiere fuente DFS o "All leads"; un run sobre audiencia Sunbiz
  resuelve 0 leads (la API ahora devuelve un error claro en ese caso).

## Multi-tenancy (fase 1)

- **`auth.tenants`** (id, name, slug unique, status). Tenant bootstrap: **Sourcy**
  (slug `sourcy`) — dueño de todo lo pre-existente.
- **`tenant_id` NOT NULL** en `auth.users` + las 4 tablas `app.*`. Un usuario = un tenant.
- **Roles** (`auth.users.role`): `superadmin` (Sourcy, crea tenants) · `admin`
  (gestiona usuarios de su tenant) · `member`. El JWT incluye `tenant_id` + `role`
  (`lib/auth.ts AuthClaims`); `lib/session.ts` → `getTenantId()`.
- **Aislamiento:** toda query/insert de `app.*` se filtra por `tenant_id` de la
  sesión (segments, call-agents, call-runs, results, refresh). **NUNCA** dejar una
  ruta `app.*` sin filtro de tenant. Los **leads (sunbiz/leadgen) son COMPARTIDOS**
  (no se filtran por tenant) — es el producto.
- **Onboarding:** superadmin → `/admin` (`/api/admin/tenants`) crea tenant + su
  primer admin. Admin → `/team` (`/api/team/users`) crea usuarios de su tenant.
  Sidebar muestra Admin/Team según rol (`layout.tsx` pasa `role` al `Sidebar`).
  `scripts/create-admin.ts` crea un superadmin en Sourcy.
- **Pendiente:** bolsas de minutos / billing por tenant (fase siguiente).

## Billing — bolsas de minutos (Stripe)

- **Precio global** editable por superadmin en `app.settings` (`price_per_minute_cents`,
  `bundle_minutes`). API `GET/PUT /api/admin/settings` + panel Pricing en `/admin`.
- **Saldo** por tenant en `auth.tenants.balance_seconds` (segundos; se muestra en min).
  Historial en `app.minute_ledger` (delta_seconds, reason, stripe_session_id, call_result_id).
- **Compra self-serve (Stripe, modo test):** `POST /api/billing/checkout` (crea
  Checkout Session, monto = minutos × precio) → redirect a Stripe → al volver,
  `POST /api/billing/confirm` (verify-on-return, **idempotente** por `stripe_session_id`)
  acredita. `GET /api/billing` = saldo + ledger. Página `/billing` (link en sidebar, todos).
  Sin webhook por ahora (localhost); webhook = futuro para prod.
- **Consumo:** `/api/call-runs` POST bloquea (402) si `balance_seconds <= 0`; el
  refresh descuenta la duración real con `debitForCall` (**idempotente** por
  `call_results.billed_seconds`). Helpers en `lib/billing.ts`; cliente en `lib/stripe.ts`.
- Env: `STRIPE_SECRET_KEY` (test) en `.env.local` (solo server). `npm i stripe`.

## Convención para tablas nuevas (Prisma, prod-only)

No hay DB de dev separada → NO usar `migrate dev` contra prod. Flujo seguro usado
para `app.saved_segments` (aditivo, verificado):
1. Snapshot del schema actual; editar `schema.prisma` (modelo nuevo + `@@schema`).
2. `prisma migrate diff --from-schema-datamodel <before> --to-schema-datamodel prisma/schema.prisma --script` → revisar (debe ser solo `CREATE`, cero `DROP`).
3. Guardar en `prisma/migrations/<timestamp>_<nombre>/migration.sql`.
4. `npm run db:migrate` (deploy) → aplica solo la migración nueva.

## Conexión n8n (contexto de la fuente Sunbiz)

Instancia: `https://n8n.sourcyinc.com/` (accesible vía MCP). La ingesta Sunbiz
es n8n-driven; DFS no usa n8n (es script Node del compañero).
