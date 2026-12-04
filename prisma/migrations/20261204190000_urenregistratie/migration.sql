-- Urenregistratie. Stempels komen van de Datafox-klok of van gsm/computer.
-- Geen voorbeeldstempels en geen extra personeel.

ALTER TABLE "Users" ADD COLUMN "transponder_id" TEXT;

CREATE UNIQUE INDEX "Users_transponder_id_key" ON "Users"("transponder_id");

CREATE TYPE "TimePunchKind" AS ENUM ('in', 'out', 'break_start', 'break_end');
CREATE TYPE "TimePunchSource" AS ENUM ('terminal', 'phone', 'desktop');

CREATE TABLE "TimePunch" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "TimePunchKind" NOT NULL,
    "server_time" TIMESTAMP(3) NOT NULL,
    "device_time" TIMESTAMP(3),
    "source" "TimePunchSource" NOT NULL,
    "client_event_id" TEXT NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimePunch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TimePunch_user_event_key" ON "TimePunch"("user_id", "client_event_id");
CREATE INDEX "TimePunch_user_time_idx" ON "TimePunch"("user_id", "server_time");
CREATE INDEX "TimePunch_server_time_idx" ON "TimePunch"("server_time");

ALTER TABLE "TimePunch"
  ADD CONSTRAINT "TimePunch_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
