-- Broodjesrad. Los van dossiers en projecten.
-- Gebruikers komen uit Users. Hier alleen extra namen, broodjes en de vrijdagkeuze.

CREATE TABLE "BroodjesPerson" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BroodjesPerson_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BroodjesPerson_name_key_key" ON "BroodjesPerson"("name_key");

-- Eén gekozen persoon per vrijdag. friday is YYYY-MM-DD in Europe/Brussels.
-- lineup: de personKeys die op het rad stonden.
CREATE TABLE "BroodjesFridayPick" (
    "id" UUID NOT NULL,
    "friday" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "person_key" TEXT NOT NULL,
    "lineup" TEXT[] NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BroodjesFridayPick_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BroodjesFridayPick_friday_key" ON "BroodjesFridayPick"("friday");
CREATE INDEX "BroodjesFridayPick_person_key_idx" ON "BroodjesFridayPick"("person_key");

-- Broodje per persoon per vrijdag.
CREATE TABLE "BroodjesSandwich" (
    "id" UUID NOT NULL,
    "friday" TEXT NOT NULL,
    "person_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sandwich" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BroodjesSandwich_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BroodjesSandwich_friday_person_key" ON "BroodjesSandwich"("friday", "person_key");
