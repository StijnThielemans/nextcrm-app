-- Urenregeling en vakantiedagen. Leeg tot iemand ze invult.
-- Belgische feestdagen worden berekend, niet opgeslagen.

CREATE TABLE "UrenRegeling" (
    "id" UUID NOT NULL,
    "mon" INTEGER,
    "tue" INTEGER,
    "wed" INTEGER,
    "thu" INTEGER,
    "fri" INTEGER,
    "sat" INTEGER,
    "sun" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UrenRegeling_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Vakantiedag" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "day" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vakantiedag_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Vakantiedag_user_day_key" ON "Vakantiedag"("user_id", "day");
CREATE INDEX "Vakantiedag_day_idx" ON "Vakantiedag"("day");

ALTER TABLE "Vakantiedag"
  ADD CONSTRAINT "Vakantiedag_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
