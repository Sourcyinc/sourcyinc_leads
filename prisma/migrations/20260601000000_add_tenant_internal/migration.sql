-- AlterTable
ALTER TABLE "auth"."tenants" ADD COLUMN     "is_internal" BOOLEAN NOT NULL DEFAULT false;

-- Mark the Sourcy bootstrap tenant as internal (platform staff: unmetered, no balance enforcement).
UPDATE "auth"."tenants" SET "is_internal" = TRUE WHERE "slug" = 'sourcy';

