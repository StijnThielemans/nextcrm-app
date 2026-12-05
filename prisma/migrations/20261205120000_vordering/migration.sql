-- Vorderingsstaat. Bestaande offertes, dossiers en voorbeeldfacturen blijven onaangeroerd.

CREATE TABLE "crm_Vorderingen" (
    "id" UUID NOT NULL,
    "opportunity_id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" UUID,
    CONSTRAINT "crm_Vorderingen_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_VorderingPercents" (
    "id" UUID NOT NULL,
    "vordering_id" UUID NOT NULL,
    "line_key" TEXT NOT NULL,
    "percent" INTEGER NOT NULL,
    CONSTRAINT "crm_VorderingPercents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_VorderingMeerwerk" (
    "id" UUID NOT NULL,
    "vordering_id" UUID NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "omschrijving" TEXT NOT NULL DEFAULT '',
    "bedrag_cent" INTEGER,
    "percent" INTEGER,
    CONSTRAINT "crm_VorderingMeerwerk_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "crm_VorderingFacturen" (
    "id" UUID NOT NULL,
    "vordering_id" UUID NOT NULL,
    "nummer" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Concept',
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "crm_VorderingFacturen_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "crm_Vorderingen_opportunity_id_key" ON "crm_Vorderingen"("opportunity_id");
CREATE INDEX "crm_Vorderingen_opportunity_id_idx" ON "crm_Vorderingen"("opportunity_id");

CREATE UNIQUE INDEX "crm_VorderingPercents_vordering_id_line_key_key" ON "crm_VorderingPercents"("vordering_id", "line_key");
CREATE INDEX "crm_VorderingPercents_vordering_id_idx" ON "crm_VorderingPercents"("vordering_id");

CREATE INDEX "crm_VorderingMeerwerk_vordering_id_idx" ON "crm_VorderingMeerwerk"("vordering_id");

CREATE UNIQUE INDEX "crm_VorderingFacturen_vordering_id_key" ON "crm_VorderingFacturen"("vordering_id");
CREATE INDEX "crm_VorderingFacturen_status_idx" ON "crm_VorderingFacturen"("status");

ALTER TABLE "crm_Vorderingen" ADD CONSTRAINT "crm_Vorderingen_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "crm_Opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_VorderingPercents" ADD CONSTRAINT "crm_VorderingPercents_vordering_id_fkey" FOREIGN KEY ("vordering_id") REFERENCES "crm_Vorderingen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_VorderingMeerwerk" ADD CONSTRAINT "crm_VorderingMeerwerk_vordering_id_fkey" FOREIGN KEY ("vordering_id") REFERENCES "crm_Vorderingen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_VorderingFacturen" ADD CONSTRAINT "crm_VorderingFacturen_vordering_id_fkey" FOREIGN KEY ("vordering_id") REFERENCES "crm_Vorderingen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
