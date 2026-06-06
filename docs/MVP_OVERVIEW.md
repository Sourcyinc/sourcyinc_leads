# Sourcy Leads — MVP Overview
*Snapshot: 2026-06-01*

---

## 1. Pitch en una línea
Plataforma **SaaS multi-tenant** de **lead-gen B2B** construida sobre fuentes
públicas poco explotadas (Sunbiz, DFS de Florida), con un **agente de IA que
califica leads por llamada** (RetellAI) y **cobro por minutos** vía Stripe.
Es el reemplazo low-cost de AudienceLab con **datos propios**.

## 2. El problema
Las empresas B2B pagan caro por listas de leads (AudienceLab, ZoomInfo…) cuya
calidad/foco a menudo no compensa, y aun así **calificar cada lead a mano** es
lento y costoso.

## 3. La solución
1. **Base propia de leads** desde fuentes públicas (compartida entre todos los tenants — es el *moat* de datos).
2. **Audiencias guardadas**: filtros segmentados reutilizables.
3. **Agente de calificación por voz**: configurable por industria, asistido por IA, llama y devuelve **score + resumen + transcript + grabación + datos extraídos**.
4. **SaaS multi-tenant** con onboarding controlado y aislamiento de datos por cliente.
5. **Monetización por minutos** (bolsas vía Stripe, precio configurable para promos).

## 4. Lo construido — MVP

| Módulo | Qué hace | Estado |
|---|---|---|
| **Leads / Multi-fuente** | 3 vistas: Companies (Sunbiz) · Licensed Professionals (DFS) · All sources. Filtros por ciudad, estado, industria, categoría, contactabilidad. | ✅ Live |
| **Overview / Analytics** | KPIs por fuente, desglose por categoría DFS, % contactabilidad, importaciones recientes. | ✅ Live |
| **Audiences / Segments** | Guardar combinaciones de fuente + filtros con nombre; reusar/aplicar/borrar. | ✅ Live |
| **Call Agent (RetellAI)** | Plantillas por industria, IA que genera prompt+preguntas+campos desde un brief, prompt completo editable, knowledge base, **custom fields** de extracción, llamadas reales (test phone en demo), resultados con score + interés + qualified + summary + transcript + grabación + costo. | ✅ Live |
| **Multi-tenancy** | Roles superadmin/admin/member. Tenants aislados. Panel para crear tenants + sus admins. Panel de equipo para gestionar usuarios. Leads compartidos; resto por tenant. | ✅ Live |
| **Billing (Stripe)** | Saldo de minutos por tenant + ledger. Compra self-serve: bolsas fijas + cantidad libre. Precio por minuto **editable global** (promos). Bloqueo al agotarse. Descuento de duración real (idempotente). | ✅ Construido (modo test — listo para flip a prod) |

## 5. Datos reales en prod (snapshot)
- **Sunbiz**: ≈ **1,424,195** empresas de Florida (registros públicos vía n8n).
- **DFS**: **3,023** profesionales con licencia (Insurance Agency, Customer Representative, Mediator, Bail Bonds, Navigator).
- **Contactabilidad DFS**: ~100% con teléfono y email.

## 6. Stack
- **Frontend/Backend**: Next.js 15 (App Router) + React 19 + Tailwind.
- **DB**: Aurora RDS Postgres, **toda gestionada por Prisma** (schemas: `sunbiz`, `leadgen`, `auth`, `app`). Migraciones aditivas, probadas en DB scratch antes de prod.
- **Voz**: **RetellAI** (Create Agent + Phone Call + Knowledge Base + Post-call Analysis con custom fields).
- **IA**: **OpenAI** (GPT-4o) para asistencia de configuración del agente.
- **Pagos**: **Stripe** (Checkout, modo test).
- **Ingesta**: n8n (Sunbiz vía SFTP) + scripts Node (DFS).
- **Auth**: JWT en cookie httpOnly + middleware Next.

## 7. Modelo de negocio
- SaaS B2B para empresas que buscan **calificar leads** (insurance, real estate, solar, PEO/HR, agencias).
- **Cobro por minutos** del Call Agent: costo de RetellAI ≈ $0.13/min; precio de venta **configurable** (ej. $0.20 normal, $0.15/$0.18 en promociones).
- Tenants compran bolsas de minutos self-serve (Stripe).
- Posible cobro adicional por suscripción / niveles de acceso a la base de leads.

## 8. Diferenciadores
1. **Datos propios** desde fuentes públicas — no dependes de proveedores caros.
2. **Calificación automática por voz** integrada — leads fríos a leads calificados sin SDR humano.
3. **Configuración asistida por IA** — un cliente no técnico crea un agente útil en minutos.
4. **Modelo de cobro flexible** (precio global editable, promociones).
5. **Multi-tenant + aislamiento desde el día 1**.

## 9. Demo en vivo (~5 min)
1. **Login** → Overview muestra los KPIs en vivo.
2. **Leads** → filtra DFS en Miami con teléfono → **Save as audience**.
3. **Call Agents** → **Generate with AI** con un brief simple → revisa el prompt → Create.
4. **Configure run** → audiencia, 1 lead, tu test phone → **Place test call**.
5. **Suena el teléfono** → conversa con el agente y cuelga.
6. **/runs/[id]** muestra score + summary + transcript + grabación + datos extraídos (auto-refresh).
7. **/billing**: el saldo bajó por la duración real de la llamada.
8. **/admin** (como superadmin): muestra el panel de tenants + edición del precio por minuto.

## 10. Roadmap
**Corto plazo**
- Flip de Stripe test → producción + webhook robusto.
- Normalización E.164 + cumplimiento (TCPA) para llamar leads reales, no solo el test phone.
- Webhooks de RetellAI (hoy polling, válido para escala baja).

**Mediano plazo**
- **Enrichment**: completar email/teléfono donde falten (especialmente Sunbiz).
- **Activation/Export**: empujar audiencias a CRMs (GHL, HubSpot) y plataformas de ads vía n8n.
- **Identity matching**: detectar al mismo prospect entre Sunbiz y DFS.

**Largo plazo**
- Más fuentes públicas (otros estados, sectores).
- Marketplace de plantillas de agente por industria.
- Reportes/métricas de campaña por tenant.

---

*Plataforma operativa: Aurora RDS · Next dev `:3001` · todos los datos en producción.*
