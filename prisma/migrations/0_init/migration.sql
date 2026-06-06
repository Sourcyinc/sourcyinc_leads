-- =====================================================================
-- Baseline migration 0_init
-- Consolidates the FULL current state of the "sourcyinc" database:
--   auth     -> dashboard users
--   sunbiz   -> companies, officers, emails, files_processed (+ trigger)
--   leadgen  -> license_categories, import_batches, licensee_leads (+ views)
-- Source: the real SQL that built production
--   (clients/sourcy_leads/sql/001-003 + the original leadgen migrations).
-- Fresh DB: `prisma migrate deploy` creates everything.
-- Existing prod: marked applied via `migrate resolve --applied 0_init` (no DDL run).
-- =====================================================================

-- ============================ auth ============================
-- ============================================================
-- Sourcy Leads — auth schema (users for the dashboard)
-- Target DB: Aurora RDS, database "sourcyinc"
-- ============================================================

CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
    id              BIGSERIAL    PRIMARY KEY,
    email           VARCHAR(255) UNIQUE NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    name            VARCHAR(120),
    role            VARCHAR(20)  NOT NULL DEFAULT 'admin',
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON auth.users (lower(email));

CREATE OR REPLACE FUNCTION auth.tg_set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON auth.users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON auth.users
    FOR EACH ROW EXECUTE FUNCTION auth.tg_set_updated_at();


-- ============================ sunbiz (core) ============================
-- ============================================================
-- Sourcy Leads — Sunbiz schema (Florida Dept. of State, Corporations)
-- Source: SFTP sunbiz.org /Public/doc/cor/  +  /Public/doc/cor/<year>/
-- File format: fixed-width daily snapshots (YYYYMMDDc.txt)
-- Target DB: Aurora RDS, database "sourcyinc"
-- ============================================================

CREATE SCHEMA IF NOT EXISTS sunbiz;

-- ============================================================
-- companies — one row per FL-registered entity (document_number is PK)
-- ============================================================
CREATE TABLE IF NOT EXISTS sunbiz.companies (
    document_number       VARCHAR(20)  PRIMARY KEY,
    entity_type           VARCHAR(40),
    company_name          TEXT         NOT NULL,
    status                VARCHAR(8),
    filing_type           VARCHAR(8),
    filing_flags          VARCHAR(20),

    mailing_address       TEXT,
    mailing_city          VARCHAR(60),
    mailing_state         VARCHAR(4),
    mailing_zip           VARCHAR(20),
    mailing_country       VARCHAR(4),

    principal_address     TEXT,
    principal_city        VARCHAR(60),
    principal_state       VARCHAR(4),
    principal_zip         VARCHAR(20),
    principal_country     VARCHAR(4),

    filing_date           DATE,

    -- Enrichment-ready (populated by separate workflows later)
    phone                 VARCHAR(40),
    email                 VARCHAR(120),
    website               VARCHAR(255),
    industry              VARCHAR(120),
    naics_code            VARCHAR(10),
    enriched              BOOLEAN      NOT NULL DEFAULT FALSE,

    -- Source tracking
    source_file           VARCHAR(40)  NOT NULL,
    source_year           SMALLINT,
    source_file_path      TEXT,
    source_file_modified  TIMESTAMPTZ,
    raw_line              TEXT,

    extracted_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_companies_company_name    ON sunbiz.companies (company_name);
CREATE INDEX IF NOT EXISTS idx_companies_principal_city  ON sunbiz.companies (principal_city);
CREATE INDEX IF NOT EXISTS idx_companies_principal_zip   ON sunbiz.companies (principal_zip);
CREATE INDEX IF NOT EXISTS idx_companies_filing_date     ON sunbiz.companies (filing_date);
CREATE INDEX IF NOT EXISTS idx_companies_entity_type     ON sunbiz.companies (entity_type);
CREATE INDEX IF NOT EXISTS idx_companies_status          ON sunbiz.companies (status);
CREATE INDEX IF NOT EXISTS idx_companies_source_year     ON sunbiz.companies (source_year);
CREATE INDEX IF NOT EXISTS idx_companies_enriched        ON sunbiz.companies (enriched);
CREATE INDEX IF NOT EXISTS idx_companies_industry        ON sunbiz.companies (industry);

-- Partial indexes for "contactability" filters in the dashboard
CREATE INDEX IF NOT EXISTS idx_companies_has_phone  ON sunbiz.companies (document_number) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_companies_has_email  ON sunbiz.companies (document_number) WHERE email IS NOT NULL;

-- ============================================================
-- officers — multiple officers per company (manager, president, agent, etc.)
-- Empty for now (current parser captures entity-level only); table is ready
-- so we can plug officer parsing in later without migrations.
-- ============================================================
CREATE TABLE IF NOT EXISTS sunbiz.officers (
    id                    BIGSERIAL    PRIMARY KEY,
    document_number       VARCHAR(20)  NOT NULL REFERENCES sunbiz.companies(document_number) ON DELETE CASCADE,
    position_in_record    SMALLINT     NOT NULL,
    title                 VARCHAR(20),
    role_code             VARCHAR(10),
    name_last             VARCHAR(80),
    name_first            VARCHAR(80),
    name_middle           VARCHAR(40),
    address               TEXT,
    city                  VARCHAR(60),
    state                 VARCHAR(4),
    zip                   VARCHAR(20),
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (document_number, position_in_record)
);

CREATE INDEX IF NOT EXISTS idx_officers_document_number  ON sunbiz.officers (document_number);
CREATE INDEX IF NOT EXISTS idx_officers_name_last_first  ON sunbiz.officers (name_last, name_first);
CREATE INDEX IF NOT EXISTS idx_officers_role_code        ON sunbiz.officers (role_code);

-- ============================================================
-- files_processed — tracks ingested files so we never reprocess
-- ============================================================
CREATE TABLE IF NOT EXISTS sunbiz.files_processed (
    filename              VARCHAR(40)  PRIMARY KEY,
    source_path           TEXT         NOT NULL,
    source_year           SMALLINT,
    file_modified         TIMESTAMPTZ,
    record_count          INTEGER      NOT NULL DEFAULT 0,
    processing_status     VARCHAR(20)  NOT NULL DEFAULT 'success',
    error_message         TEXT,
    processed_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_files_source_year   ON sunbiz.files_processed (source_year);
CREATE INDEX IF NOT EXISTS idx_files_processed_at  ON sunbiz.files_processed (processed_at);

-- ============================================================
-- updated_at trigger on companies
-- ============================================================
CREATE OR REPLACE FUNCTION sunbiz.tg_set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_companies_updated_at ON sunbiz.companies;
CREATE TRIGGER trg_companies_updated_at
    BEFORE UPDATE ON sunbiz.companies
    FOR EACH ROW EXECUTE FUNCTION sunbiz.tg_set_updated_at();


-- ============================ sunbiz (emails) ============================
-- ============================================================
-- Sourcy Leads — Sunbiz emails (DHE quarterly dumps)
-- Source: SFTP sunbiz.org /Public/doc/DHE/email_YYYYqN.zip
-- File format: <document_number>,<email>  (one row per line)
-- ============================================================

-- ============================================================
-- emails — one row per (document_number, lower(email)) pair
-- document_number is NOT a FK because legacy IDs (e.g. "000010")
-- won't always match sunbiz.companies (current format is L26...).
-- The join workflow will reconcile this later.
-- ============================================================
CREATE TABLE IF NOT EXISTS sunbiz.emails (
    id              BIGSERIAL    PRIMARY KEY,
    document_number VARCHAR(20)  NOT NULL,
    email           VARCHAR(255) NOT NULL,
    email_lower     VARCHAR(255) GENERATED ALWAYS AS (lower(email)) STORED,

    source_file     VARCHAR(60)  NOT NULL,
    source_year     SMALLINT,
    source_quarter  SMALLINT,

    extracted_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    UNIQUE (document_number, email_lower)
);

CREATE INDEX IF NOT EXISTS idx_emails_document_number ON sunbiz.emails (document_number);
CREATE INDEX IF NOT EXISTS idx_emails_email_lower     ON sunbiz.emails (email_lower);
CREATE INDEX IF NOT EXISTS idx_emails_source_year     ON sunbiz.emails (source_year);

-- ============================================================
-- email_files_processed — tracking for the DHE zip files
-- ============================================================
CREATE TABLE IF NOT EXISTS sunbiz.email_files_processed (
    filename          VARCHAR(60)  PRIMARY KEY,
    source_path       TEXT         NOT NULL,
    source_year       SMALLINT,
    source_quarter    SMALLINT,
    file_modified     TIMESTAMPTZ,
    record_count      INTEGER      NOT NULL DEFAULT 0,
    processing_status VARCHAR(20)  NOT NULL DEFAULT 'success',
    error_message     TEXT,
    processed_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_files_source_year ON sunbiz.email_files_processed (source_year);
CREATE INDEX IF NOT EXISTS idx_email_files_status      ON sunbiz.email_files_processed (processing_status);


-- ============================ leadgen (tables) ============================
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "leadgen";

-- CreateTable
CREATE TABLE "leadgen"."license_categories" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "license_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leadgen"."import_batches" (
    "id" BIGSERIAL NOT NULL,
    "source_filename" TEXT NOT NULL,
    "source_checksum" TEXT,
    "selected_category_raw" TEXT,
    "category_id" BIGINT,
    "filter_issue_date_from" DATE,
    "filter_issue_date_to" DATE,
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total_rows_read" INTEGER NOT NULL DEFAULT 0,
    "rows_inserted" INTEGER NOT NULL DEFAULT 0,
    "rows_updated" INTEGER NOT NULL DEFAULT 0,
    "rows_skipped" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'running',
    "error_message" TEXT,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leadgen"."licensee_leads" (
    "id" BIGSERIAL NOT NULL,
    "category_id" BIGINT NOT NULL,
    "latest_batch_id" BIGINT,
    "source_batch_id" BIGINT NOT NULL,
    "license_name" TEXT NOT NULL,
    "license_number" TEXT NOT NULL,
    "business_address" TEXT,
    "business_city" TEXT,
    "state_code" TEXT,
    "zip_code" TEXT,
    "business_county" TEXT,
    "email" TEXT,
    "business_phone" TEXT,
    "npn_number" TEXT,
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "licensee_leads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "license_categories_normalized_name_key" ON "leadgen"."license_categories"("normalized_name");

-- CreateIndex
CREATE INDEX "idx_import_batches_category_id" ON "leadgen"."import_batches"("category_id");

-- CreateIndex
CREATE INDEX "idx_import_batches_imported_at" ON "leadgen"."import_batches"("imported_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_licensee_leads_license_category" ON "leadgen"."licensee_leads"("license_number", "category_id");

-- CreateIndex
CREATE INDEX "idx_licensee_leads_category_id" ON "leadgen"."licensee_leads"("category_id");

-- CreateIndex
CREATE INDEX "idx_licensee_leads_latest_batch_id" ON "leadgen"."licensee_leads"("latest_batch_id");

-- CreateIndex
CREATE INDEX "idx_licensee_leads_source_batch_id" ON "leadgen"."licensee_leads"("source_batch_id");

-- CreateIndex
CREATE INDEX "idx_licensee_leads_last_seen_at" ON "leadgen"."licensee_leads"("last_seen_at" DESC);

-- AddForeignKey
ALTER TABLE "leadgen"."import_batches" ADD CONSTRAINT "import_batches_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "leadgen"."license_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leadgen"."licensee_leads" ADD CONSTRAINT "licensee_leads_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "leadgen"."license_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leadgen"."licensee_leads" ADD CONSTRAINT "licensee_leads_latest_batch_id_fkey" FOREIGN KEY ("latest_batch_id") REFERENCES "leadgen"."import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leadgen"."licensee_leads" ADD CONSTRAINT "licensee_leads_source_batch_id_fkey" FOREIGN KEY ("source_batch_id") REFERENCES "leadgen"."import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ============================ leadgen (views) ============================
CREATE OR REPLACE VIEW leadgen.v_leads_full AS
SELECT
  l.id,
  l.category_id,
  c.name AS category_name,
  c.normalized_name AS category_normalized_name,
  l.latest_batch_id,
  l.source_batch_id,
  l.license_name,
  l.license_number,
  l.business_address,
  l.business_city,
  l.state_code,
  l.zip_code,
  l.business_county,
  l.email,
  l.business_phone,
  l.npn_number,
  l.first_seen_at,
  l.last_seen_at,
  l.updated_at
FROM leadgen.licensee_leads l
JOIN leadgen.license_categories c ON c.id = l.category_id;

CREATE OR REPLACE VIEW leadgen.v_batch_summary AS
SELECT
  b.id,
  b.source_filename,
  b.source_checksum,
  b.selected_category_raw,
  b.category_id,
  c.name AS category_name,
  c.normalized_name AS category_normalized_name,
  b.filter_issue_date_from,
  b.filter_issue_date_to,
  b.total_rows_read,
  b.rows_inserted,
  b.rows_updated,
  b.rows_skipped,
  b.status,
  b.error_message,
  b.imported_at
FROM leadgen.import_batches b
LEFT JOIN leadgen.license_categories c ON c.id = b.category_id;

CREATE OR REPLACE VIEW leadgen.v_category_totals AS
SELECT
  c.id AS category_id,
  c.name AS category_name,
  c.normalized_name AS category_normalized_name,
  COUNT(l.id) AS total_leads,
  MAX(l.last_seen_at) AS last_seen_at
FROM leadgen.license_categories c
LEFT JOIN leadgen.licensee_leads l ON l.category_id = c.id
GROUP BY c.id, c.name, c.normalized_name;
