-- Velden die het projectoverzicht zelf invult.
-- Bestaande kolommen, waaronder office_plan_start en office_plan_end, blijven.
-- Geen UPDATE van bestaande rijen.

CREATE TYPE "crm_Glass_Type" AS ENUM ('DUBBEL', 'TRIEPEL', 'BEIDE', 'ANDERE');

ALTER TABLE "crm_Opportunities" ADD COLUMN "series_choices" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "crm_Opportunities" ADD COLUMN "glass_type" "crm_Glass_Type";
ALTER TABLE "crm_Opportunities" ADD COLUMN "measurement_date" DATE;
ALTER TABLE "crm_Opportunities" ADD COLUMN "check_in_at_work" TEXT;
