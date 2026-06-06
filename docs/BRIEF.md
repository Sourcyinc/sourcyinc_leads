# Sourcy Leads — BRIEF

> Documento de contexto para no repetir la explicación si se reinicia el chat.
> Acompaña a [CONTEXT.md](CONTEXT.md) (referencia técnica) y al
> [README del dashboard](dashboard/README.md) (detalle de la app Next.js).

## Qué es este proyecto

Plataforma propia con una **base de datos extensa de leads**, segmentada para
poder filtrar por **industria, tipo de entidad, ciudad, estado, edad (donde el
dato lo permita), categoría de licencia, contactabilidad (tiene teléfono /
email), etc.** El producto visible es un **dashboard** (Next.js) donde el equipo
busca y filtra esos leads.

La idea central: **una sola plataforma que unifica múltiples fuentes de datos de
leads**. Cada fuente llega por su propio pipeline y aterriza en la misma base
Aurora RDS Postgres (`sourcyinc`), pero el dashboard debe presentarlas de forma
coherente.

## Visión de producto (SaaS B2B)

El proyecto nace de un dolor real: **antes pagábamos AudienceLab** para datos de
audiencias/leads. Ahora construimos lo nuestro a partir de **fuentes públicas
poco explotadas** (Sunbiz, DFS y futuras) que casi nadie conoce o usa. El
objetivo es convertirlo en un **SaaS para empresas que buscan leads B2B**, en
todos los mercados.

- Hoy no es más robusto que AudienceLab, pero **con el tiempo lo será**.
- AudienceLab se usa como **inspiración de producto** (módulos: audiencias,
  segmentación, enriquecimiento, activación), NO como dependencia. Su moat son
  los datos (≈280M perfiles + grafo de identidad), que no se copian con código;
  eventualmente podría volver como *fuente de datos*, no como software.
- Por ser SaaS de cara a empresas: **prioridad a una UX completa y un acabado
  visual profesional**. Se aceptan librerías de UI que ayuden a eso.

Mapa de módulos previsto (inspirado en AudienceLab, adaptado a nuestras fuentes):
`Overview/Analytics` · `Leads` (hecho) · `Audiences/Segments` · `Enrichment` ·
`Activation/Export` (vía n8n → CRM/ads) · `Sources` (salud de ingesta) · `Admin`.

## Fuentes de datos (multi-fuente)

1. **Sunbiz** (Florida Dept. of State — registros de empresas)
   - Llega vía **workflows de n8n** (SFTP de sunbiz.org → schema `sunbiz`).
   - Es lo que el dashboard muestra **hoy**.
   - Tablas: `sunbiz.companies` (+ `officers`, `emails`, `files_processed`).

2. **DFS — Florida Dept. of Financial Services** (profesionales/agencias con
   licencia: seguros, mediadores, customer representatives, etc.)
   - La ingesta la construyó **otro compañero** en el repo hermano
     `clients/sourcy-license/` (scripts Node que leen exportes CSV del portal
     [Licensee Search](https://licenseesearch.fldfs.com/) y hacen upsert).
   - Ya está **cargada en la misma base**, en el schema `leadgen`.
   - Tablas: `leadgen.licensee_leads`, `license_categories`, `import_batches`
     (+ vistas `v_leads_full`, `v_batch_summary`, `v_category_totals`).

> Habrá **más fuentes** en el futuro. El diseño debe escalar a N fuentes.

## Relación entre los dos repos/carpetas

- `clients/sourcy_leads/` → **este proyecto**: el dashboard + el schema `sunbiz`
  y `auth`. Es quien **consume y muestra** los leads.
- `clients/sourcy-license/` → trabajo del compañero: **solo ingesta** de la
  fuente DFS al schema `leadgen`. El dashboard NO ejecuta esos scripts; solo
  lee las tablas resultantes. Su doc: [sourcy-license/docs/README.md](../sourcy-license/docs/README.md).

Ambos apuntan al **mismo cluster Aurora**, base `sourcyinc`.

## Estado actual (2026-05-27)

- ✅ Dashboard funcionando localmente (`http://localhost:3001`), auth JWT.
- ✅ Datos DFS ya insertados en `leadgen` por el compañero.
- ✅ Dashboard muestra **las tres vistas**: Companies (Sunbiz), Licensed
  Professionals (DFS) y **All sources** (combinada), vía un selector de fuente.
- ✅ **Arquitectura — toda la DB bajo Prisma (hecho 2026-05-27):** baseline único
  `0_init` que representa TODO (sunbiz+auth+leadgen). Entorno nuevo se crea
  completo con `prisma migrate deploy`; prod baseline-ada sin tocar datos. Regla:
  **toda tabla nueva, solo por Prisma**. Detalle en [CONTEXT.md](CONTEXT.md).
- ✅ **Módulo 1 SaaS:** sidebar de navegación + módulo **Audiences/Segments**
  (guardar combinación fuente+filtros, listar, aplicar, borrar). Tabla
  `app.saved_segments` creada en prod vía migración aditiva.
- ✅ **Módulo 2 SaaS:** **Overview/Analytics** (`/overview`): KPIs por fuente
  (Sunbiz estimado vía `pg_class`, DFS exacto), desglose por categoría DFS,
  contactabilidad e imports recientes. Queries baratas (~0.5s).
- 🟢 **Módulo 3 (Fases 1-2 hechas) — Call Agent (RetellAI):** configurar un agente de
  llamadas que **califica leads** según la info del negocio del usuario. El
  agente "vive" en RetellAI. Flujo: el usuario responde una config (qué hace su
  negocio, criterios de calificación, preguntas), se guarda como "su agente", y
  lo puede correr contra **una audiencia guardada** (toda, datos particulares, o
  N leads). Se ven resultados por lead: cómo fue la llamada (transcript/summary)
  y un **score de interés/calificación**. Modelo de negocio: costo por minuto;
  se cobra al cliente un poco más; clientes compran **bolsas de minutos**.
- 🔜 Otros módulos: Enrichment, Activation/Export.

## Dirección SaaS / Multi-tenant (decidido, diferido)

La app será **SaaS multi-tenant**. Eso implicará: columnas `tenant_id` en tablas,
**roles** y creación/gestión de **tenants**, y el sistema de **bolsas de minutos**
por cliente para el Call Agent. **Decisión del usuario (2026-05-28):** construir
PRIMERO el módulo Call Agent (para mostrarlo) y DESPUÉS la lógica/migraciones de
multi-tenancy. Al diseñar tablas nuevas ahora, tenerlo en cuenta para minimizar
retrabajo.

## Integración DFS al dashboard — enfoque elegido

Se decidió ofrecer **tres vistas** seleccionables con un tab de fuente:

1. **Companies (Sunbiz)** — `sunbiz.companies` con sus filtros propios
   (entity type, status, industry, source year).
2. **Licensed Professionals (DFS)** — `leadgen.v_leads_full` con sus filtros
   (category, county). Etiqueta acordada: **"Licensed Professionals"**.
3. **All sources** (combinada, "todo en uno" para clientes) — ambas fuentes en
   una tabla con columna *Source* y filtros transversales (nombre, ciudad,
   estado, contactabilidad).

Razonamiento del cliente: los tabs por fuente sirven al uso interno; la vista
combinada es lo más vendible de cara a clientes (pero se mantienen las tres por
si un cliente prefiere la separación).

Detalle técnico (mapeo de campos, contrato de la API, paginación) en
[CONTEXT.md](CONTEXT.md). El usuario tiene el proyecto corriendo y ve los
cambios en vivo (refrescar el navegador).

## Cómo correr el dashboard (resumen)

```bash
cd clients/sourcy_leads/dashboard
npm install
# configurar .env.local (DB_*, JWT_SECRET) — ver dashboard/README.md
npm run dev   # → http://localhost:3001
```

## Convenciones de trabajo

- **Mantener actualizado este BRIEF y [CONTEXT.md](CONTEXT.md)** en cada cambio
  relevante (el usuario lo pidió explícitamente). Añadir entrada en "Registro de
  cambios" abajo.
- Trabajamos conectados a la **DB de producción** (tiene datos reales, millones
  de filas). Aunque estemos construyendo, **tratarla como producción**: a prod
  solo `npm run db:migrate` (deploy); nunca `migrate dev/reset/db push`.
- **Toda la DB se gestiona con Prisma** (baseline `0_init`). Tablas nuevas: editar
  `schema.prisma` → generar migración → `db:migrate` (deploy). Los `sql/00*.sql`
  quedan como legacy (su DDL ya está en `0_init`).

## Registro de cambios

- **2026-05-27** — Se crean `BRIEF.md` y `CONTEXT.md` para preservar contexto.
  Se arranca la tarea de integrar la fuente DFS (`leadgen`) al dashboard.
- **2026-05-27** — Decisión: **tres vistas** (Sunbiz / DFS "Licensed
  Professionals" / All sources combinada) con selector de fuente. Implementado:
  - `src/lib/query.ts`: parámetro `source`, forma normalizada `NormalizedLead`,
    builders por fuente (`buildSunbizSql`, `buildDfsSql`), cursor opaco.
  - `src/app/api/leads/route.ts`: orquesta las 3 vistas; la combinada pagina
    secuencial (DFS → Sunbiz) sobre la PK de cada tabla.
  - `src/app/api/categories/route.ts` (nuevo): categorías DFS para el filtro.
  - `src/components/SourceTabs.tsx` (nuevo): tabs de fuente.
  - `FiltersBar.tsx` y `LeadsTable.tsx`: filtros y columnas condicionales por
    fuente; `(app)/dashboard/page.tsx`: subtítulo dinámico.
  - Typecheck OK (`tsc --noEmit`). Pendiente verificar en vivo con datos reales.
- **2026-05-27** — Visión SaaS B2B registrada (origen: reemplazar AudienceLab con
  datos propios de fuentes públicas). AudienceLab = inspiración de producto.
- **2026-05-27** — **Toda la DB bajo Prisma (baseline `0_init`).** Se introspectó
  prod (`db pull`), se consolidó el DDL real en `dashboard/prisma/migrations/0_init`,
  se limpiaron las 2 filas viejas de `_prisma_migrations` y se hizo
  `resolve --applied 0_init`. `migrate status` al día, drift-check vacío. Scripts
  npm: `db:resolve:init/views` → `db:resolve:baseline`. `sql/00*.sql` quedan como
  legacy (su contenido vive en `0_init`).
- **2026-05-28** — Verificado que agregar tablas es seguro: prueba end-to-end en
  DB desechable `sourcyinc_pgtest` (deploy desde cero + migración aditiva sin
  tocar datos). **Módulo 1 SaaS** construido: sidebar (Leads/Audiences) +
  Audiences/Segments. Tabla `app.saved_segments` (schema `app` nuevo) creada en
  prod con el flujo aditivo. API `/api/segments` (GET/POST) + `/api/segments/[id]`
  (DELETE). UI: `Sidebar`, `(app)/audiences`, `AudiencesList`, `SaveAudienceButton`.
  Typecheck OK; CRUD verificado en vivo. Usuario probó la UI: aprobada ("cool").
- **2026-05-28** — **Módulo 2: Overview/Analytics.** `src/lib/overview.ts` (queries
  baratas: estimación `reltuples` para Sunbiz, conteos exactos para DFS, categorías,
  contactabilidad, imports recientes) + página `(app)/overview/page.tsx`. Enlace
  Overview habilitado en el sidebar. Queries verificadas en vivo (~0.5s, Sunbiz
  ≈1.42M, DFS 3023). **Pendiente: probar la UI en el navegador.**
- **2026-05-28** — **Módulo 3 (Call Agent) Fase 1.** Tablas `app.call_agents/
  call_runs/call_results` (migración aditiva a prod). `src/lib/retell.ts` (cliente
  + buildPrompt + post_call_analysis_data) y `lib/callAgents.ts` (zod).
  `/api/call-agents` (POST crea LLM+agente reales en RetellAI; GET) + `[id]`
  (GET/DELETE — el DELETE solo borra nuestra fila, NO el agente en RetellAI).
  UI: `/agents` + `AgentsManager` (wizard) + enlace en sidebar. Integración
  RetellAI verificada en vivo (create+delete de agente de prueba propio). **Regla:
  la app crea/edita SUS agentes; nunca toca los OTROS agentes existentes del usuario.**
- **2026-05-28** — **Call Agent: editar + Knowledge Base.** Columnas
  `knowledge_base`/`retell_kb_id` (migración aditiva). KB = `POST /create-knowledge-base`
  (multipart) adjuntada al LLM vía `knowledge_base_ids`. Editar agente: `PATCH
  /api/call-agents/[id]` → `update-retell-llm` + `update-agent` (+ recrea KB si
  cambió). UI: wizard con textarea de KB + botón Edit. Verificado en vivo
  (KB+LLM+agent create/update/delete de prueba).
- **2026-05-28** — **Call Agent Fase 2: runs + llamadas + resultados.**
  `/api/call-runs` (resuelve leads con teléfono de una audiencia vía
  `buildSunbizSql`/`buildDfsSql`, dispara `create-phone-call` al test phone con
  variables dinámicas {{lead_name}}, override_agent_id) + `/[id]` (GET run+results)
  + `/[id]/refresh` (polling `get-call` → score/interest/qualified/summary/
  transcript/recording/cost). UI: `RunLauncher` (/agents/[id]) + `RunResults`
  (/runs/[id], auto-poll). Typecheck OK; resolución de leads verificada en vivo.
  Nota: teléfonos de leads están en formato US display; para llamar a leads
  REALES (no demo) habrá que normalizar a E.164.
- **2026-05-28** — **Bug de prueba diagnosticado:** un run sobre audiencia Sunbiz
  daba 0 llamadas porque `sunbiz.companies.phone` está vacío (no enriquecido).
  Solo DFS es llamable hoy. La API ahora devuelve error claro si 0 leads con
  teléfono. (Llamada real al test phone confirmada funcionando con audiencia DFS.)
- **2026-05-28** — **Call Agent v2** (5 mejoras):
  - **A** UX de prueba: `RunLauncher` = "Test your agent" + banner "Test mode".
  - **B** Columnas `prompt`/`industry`/`custom_fields` (call_agents) y `custom_data`
    (call_results), migración aditiva. `buildPrompt` usa el prompt completo si está;
    `analysisFields(customFields)` = defaults + custom → post_call_analysis_data.
  - **C** `lib/agentTemplates.ts`: plantillas por industria (PEO/HR, Insurance, Real
    Estate, Solar, Blank) en el wizard.
  - **D** Editor de **custom fields** (qué extrae el agente) + display de `custom_data`
    + transcript (expandible) en `RunResults`.
  - **E** Asistente IA: `lib/openai.ts` (OpenAI, key `API_KEY_GPT`, `GPT_MODEL` o
    gpt-4o) + `/api/agent-assist` + botón "Generate with AI" (brief → prompt +
    preguntas + custom fields). Cadena verificada en vivo (OpenAI + Retell con
    custom analysis fields, autolimpiante).
- **2026-05-28** — **Multi-tenancy (fase 1).**
  - Tabla `auth.tenants` + `tenant_id` (NOT NULL) en `auth.users` y en las 4
    tablas `app.*`. Migración hand-written con **backfill**: todo lo existente →
    tenant **Sourcy**; usuarios existentes → rol **superadmin**. Probada en DB
    scratch end-to-end y aplicada a prod (0 nulls, sin pérdida de datos).
  - Roles: **superadmin** (Sourcy, crea tenants) · **admin** (gestiona usuarios de
    su tenant) · **member**. JWT lleva `tenant_id` + `role`.
  - **Aislamiento:** todas las rutas `app.*` filtran/insertan por `tenant_id` de la
    sesión (segments, call-agents, call-runs, refresh). Verificado: cada tenant ve
    solo lo suyo. **Leads (sunbiz/leadgen) siguen COMPARTIDOS** (es el producto).
  - Panel: `/api/admin/tenants` + `/admin` (superadmin crea tenant+admin);
    `/api/team/users` + `/team` (admin crea usuarios). Sidebar muestra Admin/Team
    según rol. `create-admin` ahora crea superadmin en Sourcy.
  - **Pendiente:** probar en navegador (crear tenant, entrar como su admin, ver
    aislamiento). Siguiente fase: bolsas de minutos / billing.
- **2026-05-29** — **Billing: bolsas de minutos (Stripe) + precio global.**
  - DB: `auth.tenants.balance_seconds`, `app.settings` (key-value, seed
    `price_per_minute_cents=20`, `bundle_minutes=[500,1000,5000]`),
    `app.minute_ledger`, `app.call_results.billed_seconds`. Migración aditiva
    probada en scratch + aplicada a prod.
  - `npm i stripe`; `lib/stripe.ts` (checkout session + retrieve, modo test) +
    `lib/billing.ts` (settings, balance, `credit` idempotente por
    `stripe_session_id`, `debitForCall` idempotente por `billed_seconds`).
  - **Precio global editable por superadmin:** `/api/admin/settings` + panel
    Pricing en `/admin` (precio/min + bolsas, para promos).
  - **Compra self-serve:** `/api/billing` (saldo+ledger), `/checkout` (Stripe),
    `/confirm` (acredita al volver, sin webhook — verify-on-return idempotente).
    Página `/billing` (saldo, bolsas + cantidad libre, transacciones). Link en sidebar.
  - **Consumo:** run bloqueado si saldo ≤ 0 (402); el refresh descuenta la duración
    real de cada llamada (una sola vez). Saldo/ledger por tenant.
  - Env: `STRIPE_SECRET_KEY` (test) en `.env.local`. **Pendiente:** el usuario aún
    no la puso → falta smoke en vivo + prueba en navegador (precio → comprar con
    4242… → saldo sube → llamada → saldo baja). Webhook de Stripe = futuro (prod).
- **2026-06-01** — **Tenants internos (unmetered).** Columna
  `auth.tenants.is_internal BOOLEAN DEFAULT false`; Sourcy marcado `true` (migración
  aditiva en prod). `lib/billing.isTenantInternal()` + bypass en `call-runs` POST
  (sin chequeo de saldo) y en `refresh` (marca `billed_seconds=0` sin debitar). UI
  `/billing` muestra "Unmetered" + oculta compra para internos. **Resultado:**
  superadmin/Sourcy puede correr llamadas sin minutos; el resto de tenants pagan normal.
- **2026-06-03** — **Nueva fuente de datos FLDBPR (4ta fuente del SaaS).**
  - DB: `leadgen.fldbpr_categories/imports/licensees` + vista `v_fldbpr_full` +
    seed de Hotels & Restaurants con `parser_id='hr_v1'`. Migración aditiva, sin DROPs.
  - `npm i xlsx`; `lib/fldbpr/parsers/hr.ts` mapea las 31 columnas de H&R al
    modelo normalizado; `parsers/index.ts` (registry + loadSheet) maneja
    xlsx/xls/csv; `lib/fldbpr/db.ts` upsert idempotente por `(license_number,category_id)`.
  - **API (superadmin):** `/api/data-sources/fldbpr/{categories,preview,import,imports}`.
    GET de categories abierto a cualquier autenticado (lo necesitan los filtros).
  - **UI ingesta:** sidebar entry "Data Sources" (solo superadmin) + páginas
    `/data-sources` y `/data-sources/fldbpr` con `FldbprImportFlow` (pick file +
    industry → Preview → Import), `FldbprCategories` (lista + add) e `FldbprImports`
    (historial).
  - **Integración al dashboard de Leads:** `query.ts` +`buildFldbprSql`; SOURCES
    += 'fldbpr'; cascada combined ahora **DFS → FLDBPR → Sunbiz**; `SourceTabs` 4ta
    tab "Licensed Businesses"; `FiltersBar` con categoría/county/lic_status para
    FLDBPR; `LeadsTable` columnas adaptadas; `lib/overview` añade `fldbprTotal`.
  - Parser verificado con el archivo H&R real (2536 filas, 0 columnas faltantes).
  - **Pendiente:** usuario corre `npm run db:migrate` desde su máquina (mi sandbox
    no tiene acceso a la DB porque cerraron `0.0.0.0/0`) → prueba end-to-end en
    navegador: subir el xlsx → preview → import → ver en `/dashboard?source=fldbpr`.
