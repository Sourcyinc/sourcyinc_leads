-- AlterTable
ALTER TABLE "app"."call_results" ADD COLUMN     "billed_seconds" INTEGER;

-- AlterTable
ALTER TABLE "auth"."tenants" ADD COLUMN     "balance_seconds" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "app"."settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "app"."minute_ledger" (
    "id" BIGSERIAL NOT NULL,
    "tenant_id" BIGINT NOT NULL,
    "delta_seconds" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "call_result_id" BIGINT,
    "stripe_session_id" TEXT,
    "amount_cents" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "minute_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_minute_ledger_tenant" ON "app"."minute_ledger"("tenant_id");

-- CreateIndex
CREATE INDEX "idx_minute_ledger_stripe_session" ON "app"."minute_ledger"("stripe_session_id");

-- Seed default global billing settings (superadmin can edit later)
INSERT INTO "app"."settings" ("key", "value") VALUES
  ('price_per_minute_cents', '20'),
  ('bundle_minutes', '[500,1000,5000]')
ON CONFLICT ("key") DO NOTHING;

