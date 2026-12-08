import { columns } from "@/app/[locale]/(routes)/crm/dossiers/columns";
import { TABLE_COLUMNS } from "@/lib/sales/table-layout";

describe("project list columns", () => {
  it("follows the offertedossier column ids, then the project leader", () => {
    expect(columns.map((column) => column.id)).toEqual([...TABLE_COLUMNS.dossiers]);
    expect(TABLE_COLUMNS.projects).toEqual([...columns.map((column) => column.id), "projectLeader"]);
  });
});
