-- Clock and colleague on a hand-added planning item. Both stay null on rows that already exist.

ALTER TABLE "crm_PlanningItems" ADD COLUMN "start_minutes" INTEGER,
ADD COLUMN "end_minutes" INTEGER,
ADD COLUMN "assignee_id" UUID;

CREATE INDEX "crm_PlanningItems_assignee_id_idx" ON "crm_PlanningItems"("assignee_id");

ALTER TABLE "crm_PlanningItems" ADD CONSTRAINT "crm_PlanningItems_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
