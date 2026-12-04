-- Extra velden op het projectdossier.
-- crm_Glass_Type.BEIDE blijft. Geen UPDATE van bestaande rijen.

CREATE TYPE "crm_Project_Truck" AS ENUM ('DAF', 'VOLVO');
CREATE TYPE "crm_Motor_Drive" AS ENUM ('IO', 'SWITCH');
CREATE TYPE "crm_Shading_Brand" AS ENUM ('HAROL', 'RENSON', 'ROMA');
CREATE TYPE "crm_Handle_Kind" AS ENUM ('TOUCH', 'HORIZON', 'OTHER');
CREATE TYPE "crm_Pull_Kind" AS ENUM ('REYNAERS', 'PUSH_PULL', 'FENEKO');
CREATE TYPE "crm_Cylinder_Kind" AS ENUM ('STANDARD', 'SECURITY');
CREATE TYPE "crm_Sliding_Handle" AS ENUM ('CUP', 'INSIDE_OUTSIDE');
CREATE TYPE "crm_Glass_Delivery" AS ENUM ('WERF', 'THIELEMANS');

ALTER TABLE "crm_Opportunities" ADD COLUMN "glass_note" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "glass_delivery" "crm_Glass_Delivery";
ALTER TABLE "crm_Opportunities" ADD COLUMN "truck" "crm_Project_Truck";
ALTER TABLE "crm_Opportunities" ADD COLUMN "parking_ban" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "aerial_platform" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "spider" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "moving_lift" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "finishes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "crm_Opportunities" ADD COLUMN "traffic_signs" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "crm_Opportunities" ADD COLUMN "frame_color" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "screen_fabric" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "screen_motor" "crm_Motor_Drive";
ALTER TABLE "crm_Opportunities" ADD COLUMN "screen_brand" "crm_Shading_Brand";
ALTER TABLE "crm_Opportunities" ADD COLUMN "shutter_slat" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "shutter_motor" "crm_Motor_Drive";
ALTER TABLE "crm_Opportunities" ADD COLUMN "shutter_brand" "crm_Shading_Brand";
ALTER TABLE "crm_Opportunities" ADD COLUMN "handle_kind" "crm_Handle_Kind";
ALTER TABLE "crm_Opportunities" ADD COLUMN "handle_note" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "pull_kind" "crm_Pull_Kind";
ALTER TABLE "crm_Opportunities" ADD COLUMN "pull_note" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "cylinder_kind" "crm_Cylinder_Kind";
ALTER TABLE "crm_Opportunities" ADD COLUMN "cylinder_keyed_alike" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "crm_Opportunities" ADD COLUMN "sliding_handle" "crm_Sliding_Handle";
ALTER TABLE "crm_Opportunities" ADD COLUMN "sliding_handle_button" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "crm_Opportunities" ADD COLUMN "tech_epb" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "tech_acoustics" TEXT;
ALTER TABLE "crm_Opportunities" ADD COLUMN "tech_spec" TEXT;
