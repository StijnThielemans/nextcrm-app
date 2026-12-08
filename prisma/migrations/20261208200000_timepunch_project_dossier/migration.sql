-- Project of dienstdossier op een stempel. Nooit allebei. Geen verzonnen uren.

ALTER TABLE "TimePunch" ADD COLUMN "project_id" UUID;
ALTER TABLE "TimePunch" ADD COLUMN "service_dossier_id" UUID;

ALTER TABLE "TimePunch"
  ADD CONSTRAINT "TimePunch_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "crm_Opportunities"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TimePunch"
  ADD CONSTRAINT "TimePunch_service_dossier_id_fkey"
  FOREIGN KEY ("service_dossier_id") REFERENCES "crm_ServiceDossiers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TimePunch"
  ADD CONSTRAINT "TimePunch_one_doel_check"
  CHECK ("project_id" IS NULL OR "service_dossier_id" IS NULL);

CREATE INDEX "TimePunch_project_id_idx" ON "TimePunch"("project_id");
CREATE INDEX "TimePunch_service_dossier_id_idx" ON "TimePunch"("service_dossier_id");
