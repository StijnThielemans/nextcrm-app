-- Materiaallijst op het project, ook zonder .tc-raam.
-- Bestaande projecten blijven leeg. Ingevulde rijen in een .tc-raam blijven daar staan.

ALTER TABLE "crm_Opportunities" ADD COLUMN "material_rows" JSONB;
