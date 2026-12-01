-- Broodjesrad. Los van dossiers en projecten.
-- Alleen extra namen en één keuze per vrijdag.

CREATE TABLE "BroodjesPerson" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BroodjesPerson_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BroodjesPerson_name_key_key" ON "BroodjesPerson"("name_key");

-- Eén gekozen persoon per vrijdag. friday is YYYY-MM-DD in Europe/Brussels.
CREATE TABLE "BroodjesFridayPick" (
    "id" UUID NOT NULL,
    "friday" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BroodjesFridayPick_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BroodjesFridayPick_friday_key" ON "BroodjesFridayPick"("friday");
CREATE INDEX "BroodjesFridayPick_name_idx" ON "BroodjesFridayPick"("name");
