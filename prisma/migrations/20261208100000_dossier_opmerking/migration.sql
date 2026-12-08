-- Opmerking op het offertedossier, en de kopie die alleen bij het aanmaken van het project ontstaat.
-- Bestaande dossiers en projecten blijven leeg. Een latere dossierwijziging vult het project niet bij.

ALTER TABLE "crm_Opportunities" ADD COLUMN "dossier_remark" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "project_remark" TEXT;
