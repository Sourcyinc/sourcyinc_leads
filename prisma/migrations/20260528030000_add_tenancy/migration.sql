-- Multi-tenancy: tenants table + tenant_id on users and app.* tables.
-- Hand-written: adds nullable -> backfills existing rows to the bootstrap
-- "Sourcy" tenant -> sets NOT NULL. No drops, no data loss.

-- CreateTable
CREATE TABLE "auth"."tenants" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "auth"."tenants"("slug");

-- Bootstrap tenant that owns all pre-existing data
INSERT INTO "auth"."tenants" ("name", "slug")
VALUES ('Sourcy', 'sourcy')
ON CONFLICT ("slug") DO NOTHING;

-- Add tenant_id (nullable for now)
ALTER TABLE "auth"."users"          ADD COLUMN "tenant_id" BIGINT;
ALTER TABLE "app"."saved_segments"  ADD COLUMN "tenant_id" BIGINT;
ALTER TABLE "app"."call_agents"     ADD COLUMN "tenant_id" BIGINT;
ALTER TABLE "app"."call_runs"       ADD COLUMN "tenant_id" BIGINT;
ALTER TABLE "app"."call_results"    ADD COLUMN "tenant_id" BIGINT;

-- Backfill all existing rows to the Sourcy tenant
UPDATE "auth"."users"         SET "tenant_id" = (SELECT id FROM "auth"."tenants" WHERE slug = 'sourcy') WHERE "tenant_id" IS NULL;
UPDATE "app"."saved_segments" SET "tenant_id" = (SELECT id FROM "auth"."tenants" WHERE slug = 'sourcy') WHERE "tenant_id" IS NULL;
UPDATE "app"."call_agents"    SET "tenant_id" = (SELECT id FROM "auth"."tenants" WHERE slug = 'sourcy') WHERE "tenant_id" IS NULL;
UPDATE "app"."call_runs"      SET "tenant_id" = (SELECT id FROM "auth"."tenants" WHERE slug = 'sourcy') WHERE "tenant_id" IS NULL;
UPDATE "app"."call_results"   SET "tenant_id" = (SELECT id FROM "auth"."tenants" WHERE slug = 'sourcy') WHERE "tenant_id" IS NULL;

-- Existing users become platform super-admins (Sourcy staff)
UPDATE "auth"."users" SET "role" = 'superadmin';

-- Enforce NOT NULL now that every row has a tenant
ALTER TABLE "auth"."users"          ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "app"."saved_segments"  ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "app"."call_agents"     ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "app"."call_runs"       ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "app"."call_results"    ALTER COLUMN "tenant_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "idx_users_tenant"          ON "auth"."users"("tenant_id");
CREATE INDEX "idx_saved_segments_tenant" ON "app"."saved_segments"("tenant_id");
CREATE INDEX "idx_call_agents_tenant"    ON "app"."call_agents"("tenant_id");
CREATE INDEX "idx_call_runs_tenant"      ON "app"."call_runs"("tenant_id");
CREATE INDEX "idx_call_results_tenant"   ON "app"."call_results"("tenant_id");
