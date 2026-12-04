import { PDFDocument } from "pdf-lib";

import { emptyMaterialList } from "../material-list";
import { composeWerffichePdf, werffichePdfName } from "../werffiche-pdf";

async function page(width: number, height: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([width, height]);
  return doc.save();
}

describe("werffiche pdf", () => {
  it("keeps every customer line on the first page", async () => {
    const cover = Array.from({ length: 40 }, (_, index) => ({ label: `Veld ${index}`, value: `waarde ${index}` }));
    const bytes = await composeWerffichePdf({
      cover,
      materials: emptyMaterialList(),
      checklist: [],
      fiches: null,
      positie: [],
      orders: [],
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getSize()).toEqual({ width: 595, height: 842 });
  });

  it("puts filled materials and the checklist before the fiches, then the project files", async () => {
    const materials = emptyMaterialList().map((row) => row.label === "Raam" ? { ...row, quantity: "3" } : row);
    const fiches = await page(842, 595);
    const positie = await page(595, 842);
    const order = await page(595, 842);
    const bytes = await composeWerffichePdf({
      cover: [{ label: "Klant", value: "Jan" }],
      materials,
      checklist: [{ number: "0.1", ok: false, notes: "" }],
      fiches,
      positie: [{ name: "positie.pdf", bytes: positie }],
      orders: [{ name: "bestelling.pdf", bytes: order }],
    });
    const doc = await PDFDocument.load(bytes);
    const sizes = doc.getPages().map((item) => item.getSize());
    expect(sizes.map((size) => size.width)).toEqual([595, 595, 595, 842, 595, 595]);
  });

  it("skips the material pages when nothing was filled in", async () => {
    const bytes = await composeWerffichePdf({
      cover: [{ label: "Klant", value: "Jan" }],
      materials: emptyMaterialList(),
      checklist: [{ number: "0.1", ok: true, notes: "" }],
      fiches: null,
      positie: [],
      orders: [],
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
  });

  it("gives each save its own file name", () => {
    const at = new Date("2026-12-04T15:00:00.000Z");
    const first = werffichePdfName("Werf - Peeters", "1000000126", at, "abc");
    const second = werffichePdfName("Werf - Peeters", "1000000126", at, "def");
    expect(first).not.toBe(second);
    expect(first.startsWith("Werffiche-Peeters-")).toBe(true);
    expect(first.endsWith("-abc.pdf")).toBe(true);
  });
});
