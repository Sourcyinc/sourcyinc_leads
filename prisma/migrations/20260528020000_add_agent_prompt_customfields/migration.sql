-- AlterTable
ALTER TABLE "app"."call_agents" ADD COLUMN     "custom_fields" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "industry" TEXT,
ADD COLUMN     "prompt" TEXT;

-- AlterTable
ALTER TABLE "app"."call_results" ADD COLUMN     "custom_data" JSONB;

