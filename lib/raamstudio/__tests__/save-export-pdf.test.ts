import { groupDocumentsIntoFolders } from "@/lib/sales/document-folders";
import { RAAMSTUDIO_EXPORT_CATEGORY, raamstudioExportName } from "../workspace-model";

describe("RaamStudio preview PDF", () => {
  it("lands in Fotos on the dossier file list, under the dossier number", () => {
    const name = raamstudioExportName("OFF-2026-0014");
    const folders = groupDocumentsIntoFolders([
      { id: "preview", name, category: RAAMSTUDIO_EXPORT_CATEGORY },
    ]);
    expect(name).toBe("RaamStudio OFF-2026-0014 onderaansluitingen.pdf");
    expect(folders).toEqual([
      { key: "Fotos", label: "Fotos", files: [{ id: "preview", name, category: "FOTOS" }] },
    ]);
  });
});
