import {
  MATERIAL_LABELS,
  emptyMaterialList,
  filledMaterialRows,
  materialRowFilled,
  materialRowsFromPayload,
  withMaterialRows,
} from "../material-list";

describe("materiaallijst", () => {
  it("keeps the fifteen fixed names and does not treat the name alone as filled", () => {
    expect([...MATERIAL_LABELS]).toEqual([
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
    const rows = emptyMaterialList();
    expect(rows.map((row) => row.label)).toEqual([...MATERIAL_LABELS]);
    expect(filledMaterialRows(rows)).toEqual([]);
    expect(materialRowFilled({ ...rows[0], loose: true })).toBe(true);
    expect(materialRowFilled({ ...rows[0], ready: true })).toBe(true);
    expect(materialRowFilled({ ...rows[0], quantity: "2" })).toBe(true);
    expect(filledMaterialRows(materialRowsFromPayload({
      placement_bundle: { material_rows: [{ label: "Raam" }] },
    }))).toEqual([]);
  });

  it("reads saved text onto the fixed rows and drops a row past the fifteen", () => {
    const rows = materialRowsFromPayload({
      placement_bundle: {
        material_rows: [
          { label: "Raam", bring: "  HS  ", quantity: "2", loose: true, stock: "magazijn", ready: true, place: "rek A" },
          { material: "plooiwerk - feneko", bring: "zwart" },
          { label: "Extra", bring: "weg" },
        ],
      },
    });
    expect(rows).toHaveLength(15);
    expect(rows[0]).toMatchObject({
      label: "Raam",
      bring: "HS",
      quantity: "2",
      loose: true,
      stock: "magazijn",
      ready: true,
      place: "rek A",
    });
    expect(rows.find((row) => row.label === "Plooiverk - Feneko")).toMatchObject({ bring: "zwart" });
    const desktop = materialRowsFromPayload({
      placement_bundle: {
        material_rows: [
          { material: "Plooiwerk - Feneko", quantity: "4", stock: "Magazijn", ok: true, ready: "Loods", loose_carry: true },
        ],
      },
    });
    expect(desktop.find((row) => row.label === "Plooiverk - Feneko")).toMatchObject({
      quantity: "4",
      stock: "Magazijn",
      ready: true,
      place: "Loods",
      loose: true,
      bring: "",
    });
    expect(filledMaterialRows(desktop).map((row) => row.label)).toEqual(["Plooiverk - Feneko"]);
    const extras = Array.from({ length: 16 }, () => ({ label: "Extra", bring: "" }));
    expect(materialRowsFromPayload({ placement_bundle: { material_rows: extras } })).toHaveLength(15);
  });

  it("writes the fifteen rows back and keeps the rest of the project", () => {
    const payload = { format: "thielemans-raamstudio-project", placement_bundle: { post_install_checklist: [{ number: "0.1" }] } };
    const rows = emptyMaterialList();
    rows[14] = { ...rows[14], place: "bus" };
    const next = withMaterialRows(payload, rows);
    expect(next?.format).toBe(payload.format);
    const bundle = next?.placement_bundle as { post_install_checklist: unknown; material_rows: { label: string; place: string }[] };
    expect(bundle.post_install_checklist).toEqual([{ number: "0.1" }]);
    expect(bundle.material_rows.map((row) => row.label)).toEqual([...MATERIAL_LABELS]);
    expect(bundle.material_rows[14]?.place).toBe("bus");
    expect(withMaterialRows(payload, rows.slice(0, 14))).toBeNull();
    const renamed = rows.map((row, index) => index === 0 ? { ...row, label: "Deur" as const } : row);
    expect(withMaterialRows(payload, renamed)).toBeNull();
  });
});
