-- Adres van een inklok, alleen als die een locatie had. Geen verzonnen adres.

ALTER TABLE "TimePunch" ADD COLUMN "latitude" DOUBLE PRECISION;
ALTER TABLE "TimePunch" ADD COLUMN "longitude" DOUBLE PRECISION;
ALTER TABLE "TimePunch" ADD COLUMN "address" TEXT;
