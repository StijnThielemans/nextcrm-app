-- Aanvinkvakjes voor screens en rolluiken.
-- Alleen deze nieuwe kolommen. Bestaande dossierwaarden blijven staan.
-- Een project dat al een doek, lamel, motor of merk heeft, krijgt het vakje aan.

ALTER TABLE "crm_Opportunities" ADD COLUMN "has_screens" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "crm_Opportunities" ADD COLUMN "has_shutters" BOOLEAN NOT NULL DEFAULT false;

UPDATE "crm_Opportunities"
SET "has_screens" = true
WHERE "screen_fabric" IS NOT NULL
   OR "screen_motor" IS NOT NULL
   OR "screen_brand" IS NOT NULL;

UPDATE "crm_Opportunities"
SET "has_shutters" = true
WHERE "shutter_slat" IS NOT NULL
   OR "shutter_motor" IS NOT NULL
   OR "shutter_brand" IS NOT NULL;
