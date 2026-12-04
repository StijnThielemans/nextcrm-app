-- Dienst na verkoop. Servicedossier en interventie zijn aparte rijen.
-- Bestaande klanten, projecten, documenten, mails en planning blijven onaangeroerd.

CREATE TYPE "crm_ServiceOrigin" AS ENUM ('EMAIL', 'PHONE', 'SITE');
CREATE TYPE "crm_ServiceStatus" AS ENUM ('TE_BEOORDELEN', 'IN_BEHANDELING', 'WACHT_OP_PLANNING', 'GEPLAND', 'IN_UITVOERING', 'AFGEROND', 'GESLOTEN');
CREATE TYPE "crm_ServicePriority" AS ENUM ('LAAG', 'NORMAAL', 'HOOG', 'DRINGEND');
CREATE TYPE "crm_ServiceWarranty" AS ENUM ('TE_BEOORDELEN', 'ONDER_GARANTIE', 'BETALEND');
CREATE TYPE "crm_ServiceComponent" AS ENUM ('GLAS', 'BESLAG', 'SLOT', 'PROFIEL');
CREATE TYPE "crm_ServicePlanStatus" AS ENUM ('WACHTLIJST', 'GEPLAND', 'IN_UITVOERING', 'AFGEROND');
CREATE TYPE "crm_ServiceFileKind" AS ENUM ('PHOTO', 'DOCUMENT');

CREATE TABLE "crm_ServiceDossiers" (
    "id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "reported_at" DATE NOT NULL,
    "account_id" UUID NOT NULL,
    "opportunity_id" UUID,
    "origin" "crm_ServiceOrigin" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "street" TEXT,
    "postal_code" TEXT,
    "city" TEXT,
    "country" TEXT,
    "status" "crm_ServiceStatus" NOT NULL DEFAULT 'TE_BEOORDELEN',
    "assignee_id" UUID,
    "priority" "crm_ServicePriority" NOT NULL DEFAULT 'NORMAAL',
    "next_action" TEXT,
    "follow_up_date" DATE,
    "warranty" "crm_ServiceWarranty" NOT NULL DEFAULT 'TE_BEOORDELEN',
    "contact_name" TEXT,
    "contact_phone" TEXT,
    "contact_email" TEXT,
    "internal_notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" UUID,
    CONSTRAINT "crm_ServiceDossiers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_ServicePositions" (
    "id" UUID NOT NULL,
    "dossier_id" UUID NOT NULL,
    "position_number" TEXT,
    "location" TEXT,
    "component" "crm_ServiceComponent",
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID,
    CONSTRAINT "crm_ServicePositions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_ServiceEmails" (
    "id" UUID NOT NULL,
    "dossier_id" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "from_name" TEXT,
    "from_email" TEXT,
    "email_id" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID,
    CONSTRAINT "crm_ServiceEmails_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_ServiceInterventions" (
    "id" UUID NOT NULL,
    "dossier_id" UUID NOT NULL,
    "assignment" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "street" TEXT,
    "postal_code" TEXT,
    "city" TEXT,
    "country" TEXT,
    "status" "crm_ServicePlanStatus" NOT NULL DEFAULT 'WACHTLIJST',
    "queued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approval_key" TEXT NOT NULL,
    "plan_day" DATE,
    "start_minutes" INTEGER,
    "end_minutes" INTEGER,
    "technician_id" UUID,
    "work_done" TEXT,
    "report" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "crm_ServiceInterventions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_ServiceParts" (
    "id" UUID NOT NULL,
    "intervention_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "crm_ServiceParts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_ServiceAttachments" (
    "id" UUID NOT NULL,
    "dossier_id" UUID NOT NULL,
    "position_id" UUID,
    "intervention_id" UUID,
    "service_email_id" UUID,
    "document_id" UUID NOT NULL,
    "kind" "crm_ServiceFileKind" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID,
    CONSTRAINT "crm_ServiceAttachments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_ServiceHistory" (
    "id" UUID NOT NULL,
    "dossier_id" UUID NOT NULL,
    "intervention_id" UUID,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID,
    CONSTRAINT "crm_ServiceHistory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "crm_ServiceDossiers_number_key" ON "crm_ServiceDossiers"("number");
CREATE INDEX "crm_ServiceDossiers_account_id_idx" ON "crm_ServiceDossiers"("account_id");
CREATE INDEX "crm_ServiceDossiers_opportunity_id_idx" ON "crm_ServiceDossiers"("opportunity_id");
CREATE INDEX "crm_ServiceDossiers_status_idx" ON "crm_ServiceDossiers"("status");
CREATE INDEX "crm_ServiceDossiers_assignee_id_idx" ON "crm_ServiceDossiers"("assignee_id");
CREATE INDEX "crm_ServiceDossiers_origin_idx" ON "crm_ServiceDossiers"("origin");
CREATE INDEX "crm_ServiceDossiers_priority_idx" ON "crm_ServiceDossiers"("priority");
CREATE INDEX "crm_ServiceDossiers_follow_up_date_idx" ON "crm_ServiceDossiers"("follow_up_date");
CREATE INDEX "crm_ServiceDossiers_reported_at_idx" ON "crm_ServiceDossiers"("reported_at");

CREATE INDEX "crm_ServicePositions_dossier_id_idx" ON "crm_ServicePositions"("dossier_id");

CREATE UNIQUE INDEX "crm_ServiceEmails_dossier_id_email_id_key" ON "crm_ServiceEmails"("dossier_id", "email_id");
CREATE INDEX "crm_ServiceEmails_dossier_id_idx" ON "crm_ServiceEmails"("dossier_id");
CREATE INDEX "crm_ServiceEmails_email_id_idx" ON "crm_ServiceEmails"("email_id");

CREATE UNIQUE INDEX "crm_ServiceInterventions_dossier_id_approval_key_key" ON "crm_ServiceInterventions"("dossier_id", "approval_key");
CREATE INDEX "crm_ServiceInterventions_dossier_id_idx" ON "crm_ServiceInterventions"("dossier_id");
CREATE INDEX "crm_ServiceInterventions_status_idx" ON "crm_ServiceInterventions"("status");
CREATE INDEX "crm_ServiceInterventions_plan_day_idx" ON "crm_ServiceInterventions"("plan_day");
CREATE INDEX "crm_ServiceInterventions_technician_id_idx" ON "crm_ServiceInterventions"("technician_id");
CREATE INDEX "crm_ServiceInterventions_queued_at_idx" ON "crm_ServiceInterventions"("queued_at");

CREATE INDEX "crm_ServiceParts_intervention_id_idx" ON "crm_ServiceParts"("intervention_id");

CREATE INDEX "crm_ServiceAttachments_dossier_id_idx" ON "crm_ServiceAttachments"("dossier_id");
CREATE INDEX "crm_ServiceAttachments_position_id_idx" ON "crm_ServiceAttachments"("position_id");
CREATE INDEX "crm_ServiceAttachments_intervention_id_idx" ON "crm_ServiceAttachments"("intervention_id");
CREATE INDEX "crm_ServiceAttachments_service_email_id_idx" ON "crm_ServiceAttachments"("service_email_id");
CREATE INDEX "crm_ServiceAttachments_document_id_idx" ON "crm_ServiceAttachments"("document_id");

CREATE INDEX "crm_ServiceHistory_dossier_id_createdAt_idx" ON "crm_ServiceHistory"("dossier_id", "createdAt");
CREATE INDEX "crm_ServiceHistory_intervention_id_idx" ON "crm_ServiceHistory"("intervention_id");

ALTER TABLE "crm_ServiceDossiers" ADD CONSTRAINT "crm_ServiceDossiers_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "crm_Accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceDossiers" ADD CONSTRAINT "crm_ServiceDossiers_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "crm_Opportunities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceDossiers" ADD CONSTRAINT "crm_ServiceDossiers_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "crm_ServicePositions" ADD CONSTRAINT "crm_ServicePositions_dossier_id_fkey" FOREIGN KEY ("dossier_id") REFERENCES "crm_ServiceDossiers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "crm_ServiceEmails" ADD CONSTRAINT "crm_ServiceEmails_dossier_id_fkey" FOREIGN KEY ("dossier_id") REFERENCES "crm_ServiceDossiers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceEmails" ADD CONSTRAINT "crm_ServiceEmails_email_id_fkey" FOREIGN KEY ("email_id") REFERENCES "Email"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "crm_ServiceInterventions" ADD CONSTRAINT "crm_ServiceInterventions_dossier_id_fkey" FOREIGN KEY ("dossier_id") REFERENCES "crm_ServiceDossiers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceInterventions" ADD CONSTRAINT "crm_ServiceInterventions_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "crm_ServiceParts" ADD CONSTRAINT "crm_ServiceParts_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "crm_ServiceInterventions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "crm_ServiceAttachments" ADD CONSTRAINT "crm_ServiceAttachments_dossier_id_fkey" FOREIGN KEY ("dossier_id") REFERENCES "crm_ServiceDossiers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceAttachments" ADD CONSTRAINT "crm_ServiceAttachments_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "crm_ServicePositions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceAttachments" ADD CONSTRAINT "crm_ServiceAttachments_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "crm_ServiceInterventions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceAttachments" ADD CONSTRAINT "crm_ServiceAttachments_service_email_id_fkey" FOREIGN KEY ("service_email_id") REFERENCES "crm_ServiceEmails"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceAttachments" ADD CONSTRAINT "crm_ServiceAttachments_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "Documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "crm_ServiceHistory" ADD CONSTRAINT "crm_ServiceHistory_dossier_id_fkey" FOREIGN KEY ("dossier_id") REFERENCES "crm_ServiceDossiers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_ServiceHistory" ADD CONSTRAINT "crm_ServiceHistory_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "crm_ServiceInterventions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "NumberSeries" ("id", "scope", "name", "template", "resetPolicy", "counter", "isDefault", "active", "updatedAt")
SELECT gen_random_uuid(), 'service', 'Dienst na verkoop', 'DNV-{YYYY}-{####}', 'YEARLY', 0, true, true, now()
WHERE NOT EXISTS (
  SELECT 1 FROM "NumberSeries" WHERE "scope" = 'service' AND "isDefault" = true
);
