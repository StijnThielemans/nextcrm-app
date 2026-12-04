import { emptyMaterialList, filledMaterialRows, materialRowsFromPayload, withMaterialRows } from "../material-list";

describe("material list", () => {
  it("keeps the fixed rows empty until someone fills one", () => {
    const rows = emptyMaterialList();
    expect(rows.map((row) => row.label)).toEqual([
      "Raam",
      "Deur",
      "Schuifdeur",
      "Glas",
      "Screen",
      "Rolluiken",
      "Plooiverk - Feneko",
      "Sandwichpaneel",
      "Trekkers",
      "Profielen Reynaers",
      "Vliezenramen / MSD / plissé",
      "Ankers volgens bijlagen",
      "Bouten moeren Berner",
      "Thermoblokken",
      "Slabben",
    ]);
    expect(filledMaterialRows(rows)).toEqual([]);
  });

  it("reads a desktop row onto the fixed label and treats a quantity as filled", () => {
    const rows = materialRowsFromPayload({
      placement_bundle: {
        material_rows: [
          { material: "Plooiwerk - Feneko", quantity: "4", stock: "Magazijn", ok: true, ready: "Loods", loose_carry: true },
        ],
      },
    });
    const row = rows.find((item) => item.label === "Plooiverk - Feneko");
    expect(row).toMatchObject({ quantity: "4", stock: "Magazijn", ready: true, place: "Loods", loose: true, bring: "" });
    expect(filledMaterialRows(rows)).toEqual([row]);
  });

  it("refuses a list that drops or renames a fixed row", () => {
    const rows = emptyMaterialList();
    expect(withMaterialRows({ placement_bundle: { post_install_checklist: [{ number: "0.1" }] } }, rows.slice(1))).toBeNull();
    const renamed = rows.map((row, index) => index === 0 ? { ...row, label: "Deur" as const } : row);
    expect(withMaterialRows({}, renamed)).toBeNull();
  });

  it("stores the fifteen rows and leaves the checklist in place", () => {
    const rows = emptyMaterialList().map((row) => row.label === "Glas" ? { ...row, quantity: "2" } : row);
    const next = withMaterialRows({ placement_bundle: { post_install_checklist: [{ number: "0.1", ok: true, notes: "" }] } }, rows);
    const bundle = (next?.placement_bundle ?? {}) as { material_rows: unknown[]; post_install_checklist: unknown[] };
    expect(bundle.material_rows).toHaveLength(15);
    expect(bundle.post_install_checklist).toEqual([{ number: "0.1", ok: true, notes: "" }]);
  });
});
