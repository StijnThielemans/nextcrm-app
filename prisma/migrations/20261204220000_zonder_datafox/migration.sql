-- Badgekoppeling en de terminalbron gaan eruit. Bestaande stempels blijven uren.

ALTER TABLE "Users" DROP CONSTRAINT IF EXISTS "Users_transponder_id_key";
DROP INDEX IF EXISTS "Users_transponder_id_key";
ALTER TABLE "Users" DROP COLUMN IF EXISTS "transponder_id";

CREATE TYPE "TimePunchSource_new" AS ENUM ('phone', 'desktop');

ALTER TABLE "TimePunch" ALTER COLUMN "source" TYPE "TimePunchSource_new" USING (
  CASE WHEN "source"::text = 'terminal' THEN 'desktop' ELSE "source"::text END
)::"TimePunchSource_new";

DROP TYPE "TimePunchSource";
ALTER TYPE "TimePunchSource_new" RENAME TO "TimePunchSource";
