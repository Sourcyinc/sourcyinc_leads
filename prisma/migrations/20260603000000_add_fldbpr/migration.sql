-- CreateTable
CREATE TABLE "leadgen"."fldbpr_categories" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "parser_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fldbpr_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leadgen"."fldbpr_imports" (
    "id" BIGSERIAL NOT NULL,
    "source_filename" TEXT NOT NULL,
    "source_checksum" TEXT,
    "category_id" BIGINT NOT NULL,
    "parser_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'running',
    "total_rows_read" INTEGER NOT NULL DEFAULT 0,
    "rows_inserted" INTEGER NOT NULL DEFAULT 0,
    "rows_updated" INTEGER NOT NULL DEFAULT 0,
    "rows_skipped" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "imported_by_user_id" BIGINT,

    CONSTRAINT "fldbpr_imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leadgen"."fldbpr_licensees" (
    "id" BIGSERIAL NOT NULL,
    "category_id" BIGINT NOT NULL,
    "source_batch_id" BIGINT NOT NULL,
    "latest_batch_id" BIGINT,
    "license_number" TEXT NOT NULL,
    "lic_code" TEXT,
    "description" TEXT,
    "units" INTEGER,
    "lic_status" TEXT,
    "sec_status" TEXT,
    "lic_expiry" DATE,
    "owner_name" TEXT,
    "dba_name" TEXT,
    "location_address" TEXT,
    "location_address_line3" TEXT,
    "location_city" TEXT,
    "location_state" TEXT,
    "location_zip" TEXT,
    "location_county" TEXT,
    "location_phone" TEXT,
    "location_email" TEXT,
    "main_routing" TEXT,
    "main_address" TEXT,
    "main_city" TEXT,
    "main_state" TEXT,
    "main_zip" TEXT,
    "main_phone" TEXT,
    "main_email" TEXT,
    "mail_routing" TEXT,
    "mail_address" TEXT,
    "mail_city" TEXT,
    "mail_state" TEXT,
    "mail_zip" TEXT,
    "mail_phone" TEXT,
    "mailing_email" TEXT,
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fldbpr_licensees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fldbpr_categories_normalized_name_key" ON "leadgen"."fldbpr_categories"("normalized_name");

-- CreateIndex
CREATE INDEX "idx_fldbpr_imports_category" ON "leadgen"."fldbpr_imports"("category_id");

-- CreateIndex
CREATE INDEX "idx_fldbpr_imports_imported_at" ON "leadgen"."fldbpr_imports"("imported_at" DESC);

-- CreateIndex
CREATE INDEX "idx_fldbpr_licensees_category" ON "leadgen"."fldbpr_licensees"("category_id");

-- CreateIndex
CREATE INDEX "idx_fldbpr_licensees_source_batch" ON "leadgen"."fldbpr_licensees"("source_batch_id");

-- CreateIndex
CREATE INDEX "idx_fldbpr_licensees_last_seen" ON "leadgen"."fldbpr_licensees"("last_seen_at" DESC);

-- CreateIndex
CREATE INDEX "idx_fldbpr_licensees_county" ON "leadgen"."fldbpr_licensees"("location_county");

-- CreateIndex
CREATE INDEX "idx_fldbpr_licensees_lic_status" ON "leadgen"."fldbpr_licensees"("lic_status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_fldbpr_licensees_license_category" ON "leadgen"."fldbpr_licensees"("license_number", "category_id");

-- AddForeignKey
ALTER TABLE "leadgen"."fldbpr_imports" ADD CONSTRAINT "fldbpr_imports_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "leadgen"."fldbpr_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leadgen"."fldbpr_licensees" ADD CONSTRAINT "fldbpr_licensees_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "leadgen"."fldbpr_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leadgen"."fldbpr_licensees" ADD CONSTRAINT "fldbpr_licensees_source_batch_id_fkey" FOREIGN KEY ("source_batch_id") REFERENCES "leadgen"."fldbpr_imports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leadgen"."fldbpr_licensees" ADD CONSTRAINT "fldbpr_licensees_latest_batch_id_fkey" FOREIGN KEY ("latest_batch_id") REFERENCES "leadgen"."fldbpr_imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed: Hotels & Restaurants division (parser implemented as 'hr_v1')
INSERT INTO "leadgen"."fldbpr_categories" ("name", "normalized_name", "parser_id")
VALUES ('Hotels & Restaurants', 'hotels_restaurants', 'hr_v1')
ON CONFLICT ("normalized_name") DO NOTHING;

-- View: licensees joined with their category (parallel to v_leads_full for DFS)
CREATE OR REPLACE VIEW "leadgen"."v_fldbpr_full" AS
SELECT
  l.id, l.category_id, c.name AS category_name, c.normalized_name AS category_normalized_name,
  l.source_batch_id, l.latest_batch_id,
  l.license_number, l.lic_code, l.description, l.units,
  l.lic_status, l.sec_status, l.lic_expiry,
  l.owner_name, l.dba_name,
  l.location_address, l.location_address_line3, l.location_city, l.location_state,
  l.location_zip, l.location_county, l.location_phone, l.location_email,
  l.main_routing, l.main_address, l.main_city, l.main_state, l.main_zip, l.main_phone, l.main_email,
  l.mail_routing, l.mail_address, l.mail_city, l.mail_state, l.mail_zip, l.mail_phone, l.mailing_email,
  l.first_seen_at, l.last_seen_at, l.updated_at
FROM "leadgen"."fldbpr_licensees" l
JOIN "leadgen"."fldbpr_categories" c ON c.id = l.category_id;

