import { PDFDocument } from "pdf-lib";

import { emptyMaterialList } from "../material-list";
import { buildRaamfichePdf } from "../raamfiche-pdf";
import {
  bestellingPdfFiles,
  composeWerffichePdf,
  storedPositieKind,
  werffichePdfName,
  werfficheSectionPlan,
} from "../werffiche-pdf";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function fiche(number: string) {
  return { number, place: "voorgevel", note: "", pictures: [] as [], ok: false };
}

async function orderPdf() {
  const doc = await PDFDocument.create();
  doc.addPage([180, 240]);
  doc.addPage([180, 240]);
  return doc.save();
}

describe("werffiche page order", () => {
  it("lists cover, then only the sections that have something to print", () => {
    const materials = emptyMaterialList();
    expect(werfficheSectionPlan({
      materials,
      checklist: [],
      includeFiches: false,
      positieCount: 0,
      orderCount: 0,
    })).toEqual(["cover"]);
    materials[0] = { ...materials[0], quantity: "1" };
    expect(werfficheSectionPlan({
      materials,
      checklist: [{ number: "0.1" }],
      includeFiches: true,
      positieCount: 1,
      orderCount: 2,
    })).toEqual(["cover", "materials", "checklist", "fiches", "positie", "orders"]);
    expect(werfficheSectionPlan({
      materials: emptyMaterialList(),
      checklist: [{ number: "  " }],
      includeFiches: false,
      positieCount: 0,
      orderCount: 0,
    })).toEqual(["cover"]);
  });

  it("names the file with a Brussels timestamp and a short id", () => {
    expect(werffichePdfName("Klant - Villa", "1000000126", new Date("2026-12-04T23:30:00.000Z"), "abc-def-ghij")).toBe(
      "Werffiche-Villa-20261205-003000-abcdefgh.pdf",
    );
    expect(werffichePdfName("Villa", "1000000126", new Date("2026-07-01T22:15:04.000Z"), "xyz")).toBe(
      "Werffiche-Villa-20260702-001504-xyz.pdf",
    );
  });

  it("keeps bestelling PDFs and skips other positie types", () => {
    expect(bestellingPdfFiles([
      { id: "1", name: "order.pdf", category: "BESTELLINGEN" },
      { id: "2", name: "kosten.xlsx", category: "BESTELLINGEN" },
      { id: "3", name: "plan.pdf", category: "PLANNEN" },
      { id: "1", name: "order.pdf", category: "BESTELLINGEN" },
    ]).map((file) => file.id)).toEqual(["1"]);
    expect(storedPositieKind("gevel.png", PNG)).toBe("png");
    expect(storedPositieKind("foto.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBe("jpeg");
    expect(storedPositieKind("blad.pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe("pdf");
    expect(storedPositieKind("foto.heic", new Uint8Array([1, 2, 3, 4]))).toBe("heic");
    expect(storedPositieKind("plaat.gif", new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBe("skip");
  });

  it("builds one cover page, then materials, checklist, fiches, positie and orders", async () => {
    const many = Array.from({ length: 40 }, (_, index) => ({ label: `Veld ${index}`, value: "waarde ".repeat(12) }));
    const coverOnly = await composeWerffichePdf({
      cover: many,
      materials: emptyMaterialList(),
      checklist: [],
      fiches: null,
      positie: [{ name: "plaat.gif", bytes: new Uint8Array([0x47, 0x49, 0x46]) }],
      orders: [{ name: "kapot.pdf", bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3]) }],
    });
    expect((await PDFDocument.load(coverOnly)).getPageCount()).toBe(1);

    const fichePdf = await buildRaamfichePdf({
      projectLabel: "P",
      pages: [fiche("0.1"), fiche("0.2"), fiche("0.3"), fiche("0.4")],
      checklist: [],
    });
    const materials = emptyMaterialList();
    materials[3] = { ...materials[3], bring: "33.1", loose: true };
    const bytes = await composeWerffichePdf({
      cover: [{ label: "Klant", value: "Jan" }],
      materials,
      checklist: [{ number: "0.1", ok: true, notes: "klaar" }],
      fiches: fichePdf,
      positie: [{ name: "gevel.png", bytes: PNG }],
      orders: [{ name: "order.pdf", bytes: await orderPdf() }],
    });
    const pdf = await PDFDocument.load(bytes);
    const checklistOnly = await composeWerffichePdf({
      cover: [{ label: "Klant", value: "Jan" }],
      materials: emptyMaterialList(),
      checklist: [{ number: "0.1", ok: true, notes: "" }],
      fiches: null,
      positie: [],
      orders: [],
    });
    expect((await PDFDocument.load(checklistOnly)).getPageCount()).toBe(2);
    expect(pdf.getPages().map((page) => [page.getWidth(), page.getHeight()])).toEqual([
      [595, 842],
      [595, 842],
      [595, 842],
      [842, 595],
      [842, 595],
      [595, 842],
      [180, 240],
      [180, 240],
    ]);
  });
});
