-- CreateTable
CREATE TABLE "app"."call_agents" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "business_name" TEXT,
    "business_info" TEXT,
    "qualification_criteria" TEXT,
    "questions" JSONB NOT NULL DEFAULT '[]',
    "voice_id" TEXT NOT NULL DEFAULT '11labs-Adrian',
    "language" TEXT NOT NULL DEFAULT 'en-US',
    "retell_llm_id" TEXT,
    "retell_agent_id" TEXT,
    "created_by_id" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_agents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."call_runs" (
    "id" BIGSERIAL NOT NULL,
    "agent_id" BIGINT NOT NULL,
    "segment_id" BIGINT,
    "source" TEXT NOT NULL DEFAULT 'all',
    "filters" JSONB NOT NULL DEFAULT '{}',
    "lead_limit" INTEGER NOT NULL DEFAULT 10,
    "test_mode" BOOLEAN NOT NULL DEFAULT true,
    "test_phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "total_leads" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."call_results" (
    "id" BIGSERIAL NOT NULL,
    "run_id" BIGINT NOT NULL,
    "lead_uid" TEXT,
    "lead_name" TEXT,
    "lead_phone" TEXT,
    "to_number" TEXT,
    "retell_call_id" TEXT,
    "call_status" TEXT NOT NULL DEFAULT 'pending',
    "duration_ms" INTEGER,
    "cost_cents" INTEGER,
    "qualification_score" INTEGER,
    "interest_level" TEXT,
    "qualified" BOOLEAN,
    "summary" TEXT,
    "transcript" TEXT,
    "recording_url" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_call_agents_created_by" ON "app"."call_agents"("created_by_id");

-- CreateIndex
CREATE INDEX "idx_call_runs_agent" ON "app"."call_runs"("agent_id");

-- CreateIndex
CREATE INDEX "idx_call_results_run" ON "app"."call_results"("run_id");

-- CreateIndex
CREATE INDEX "idx_call_results_retell_call" ON "app"."call_results"("retell_call_id");

-- AddForeignKey
ALTER TABLE "app"."call_runs" ADD CONSTRAINT "call_runs_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "app"."call_agents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."call_results" ADD CONSTRAINT "call_results_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "app"."call_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

