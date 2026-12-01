-- Raamnummers op bestaande werffoto's. De fotobestanden blijven Documents.
CREATE TABLE "crm_WerffotoNumbering" (
    "id" UUID NOT NULL,
    "opportunity_id" UUID NOT NULL,
    "floor_code" TEXT NOT NULL DEFAULT '0',
    "next_number" TEXT NOT NULL DEFAULT '0.1',
    "photos" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crm_WerffotoNumbering_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "crm_WerffotoNumbering_opportunity_id_key" ON "crm_WerffotoNumbering"("opportunity_id");

ALTER TABLE "crm_WerffotoNumbering" ADD CONSTRAINT "crm_WerffotoNumbering_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "crm_Opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
