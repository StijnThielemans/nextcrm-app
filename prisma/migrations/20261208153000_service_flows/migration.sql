-- Twee flows op het bestaande dienstdossier. Bestaande rijen houden een lege flow en hun status.

ALTER TYPE "crm_ServiceOrigin" ADD VALUE 'COLLEAGUE';
ALTER TYPE "crm_ServiceOrigin" ADD VALUE 'WHATSAPP';
ALTER TYPE "crm_ServiceOrigin" ADD VALUE 'PROJECT_LEADER';

CREATE TYPE "crm_ServiceFlow" AS ENUM ('SERVICEOPDRACHT', 'AFWERKING');
CREATE TYPE "crm_ServiceQuoteRoute" AS ENUM ('ZELF', 'CALCULATIE');
CREATE TYPE "crm_ServiceAfter" AS ENUM ('OPEN', 'OPGELOST', 'NIET_OPGELOST', 'ALLES_IN_ORDE', 'TERUG_PROJECTLEIDER', 'TERUG_ANALYSE');

ALTER TABLE "crm_ServiceDossiers"
  ADD COLUMN "flow" "crm_ServiceFlow",
  ADD COLUMN "problem" TEXT,
  ADD COLUMN "parts_needed" BOOLEAN,
  ADD COLUMN "parts_detail" TEXT,
  ADD COLUMN "parts_to_order" BOOLEAN,
  ADD COLUMN "order_id" UUID,
  ADD COLUMN "quote_needed" BOOLEAN,
  ADD COLUMN "quote_route" "crm_ServiceQuoteRoute",
  ADD COLUMN "quote_id" UUID,
  ADD COLUMN "people_count" INTEGER,
  ADD COLUMN "crew_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "estimate_minutes" INTEGER,
  ADD COLUMN "need_stelling" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "need_kraan" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "need_hoogwerker" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "need_spin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "need_tvh" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "deliveries_checked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "lift_ordered" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "crane_planned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "region_planned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "customer_notified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "articles_on_order" BOOLEAN,
  ADD COLUMN "delivery_on" DATE,
  ADD COLUMN "reserve_on" DATE,
  ADD COLUMN "plan_immediately" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "report_to_stijn" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "after_result" "crm_ServiceAfter" NOT NULL DEFAULT 'OPEN';

CREATE INDEX "crm_ServiceDossiers_flow_idx" ON "crm_ServiceDossiers"("flow");
CREATE INDEX "crm_ServiceDossiers_order_id_idx" ON "crm_ServiceDossiers"("order_id");
CREATE INDEX "crm_ServiceDossiers_quote_id_idx" ON "crm_ServiceDossiers"("quote_id");

ALTER TABLE "crm_ServiceDossiers"
  ADD CONSTRAINT "crm_ServiceDossiers_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "crm_Orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "crm_ServiceDossiers"
  ADD CONSTRAINT "crm_ServiceDossiers_quote_id_fkey"
  FOREIGN KEY ("quote_id") REFERENCES "crm_ExternalQuotes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "crm_ServiceFacturen" (
  "id" UUID NOT NULL,
  "dossier_id" UUID NOT NULL,
  "nummer" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'Concept',
  "payload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "crm_ServiceFacturen_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "crm_ServiceFacturen_dossier_id_key" ON "crm_ServiceFacturen"("dossier_id");
CREATE INDEX "crm_ServiceFacturen_status_idx" ON "crm_ServiceFacturen"("status");

ALTER TABLE "crm_ServiceFacturen"
  ADD CONSTRAINT "crm_ServiceFacturen_dossier_id_fkey"
  FOREIGN KEY ("dossier_id") REFERENCES "crm_ServiceDossiers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
