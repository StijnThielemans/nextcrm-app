import { PDFDocument } from "pdf-lib";

import { buildRaamfichePdf, RAAMFICHE_WINDOWS_PER_PAGE } from "../raamfiche-pdf";

function fiche(number: string, ok = false) {
  return { number, place: "voorgevel", note: "", pictures: [], ok };
}

describe("raamfiche pdf", () => {
  it("puts three windows on a page and keeps a remainder on the next page", async () => {
    expect(RAAMFICHE_WINDOWS_PER_PAGE).toBe(3);
    const one = await buildRaamfichePdf({ projectLabel: "P", pages: [fiche("0.1")] });
    const three = await buildRaamfichePdf({
      projectLabel: "P",
      pages: [fiche("0.1"), fiche("0.2"), fiche("0.3")],
    });
    const four = await buildRaamfichePdf({
      projectLabel: "P",
      pages: [fiche("0.1"), fiche("0.2"), fiche("0.3"), fiche("0.4")],
    });
    expect(one).not.toBeNull();
    expect(three).not.toBeNull();
    expect(four).not.toBeNull();
    expect((await PDFDocument.load(one!)).getPageCount()).toBe(1);
    expect((await PDFDocument.load(three!)).getPageCount()).toBe(1);
    expect((await PDFDocument.load(four!)).getPageCount()).toBe(2);
    expect(await buildRaamfichePdf({ projectLabel: "P", pages: [] })).toBeNull();
  });

  it("skips a window that is OK and adds the checklist", async () => {
    const bytes = await buildRaamfichePdf({
      projectLabel: "P",
      pages: [fiche("0.1"), fiche("0.2", true), fiche("0.3"), fiche("0.4")],
      checklist: [
        { number: "0.1", ok: false, notes: "" },
        { number: "0.2", ok: true, notes: "geplaatst" },
        { number: "0.3", ok: false, notes: "" },
        { number: "0.4", ok: false, notes: "dorpel" },
      ],
    });
    expect(bytes).not.toBeNull();
    const pdf = await PDFDocument.load(bytes!);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(0).getWidth()).toBeGreaterThan(pdf.getPage(0).getHeight());
    expect(pdf.getPage(1).getHeight()).toBeGreaterThan(pdf.getPage(1).getWidth());
    const onlyChecklist = await buildRaamfichePdf({
      projectLabel: "P",
      pages: [fiche("0.1", true)],
      checklist: [{ number: "0.1", ok: true, notes: "klaar" }],
    });
    expect((await PDFDocument.load(onlyChecklist!)).getPageCount()).toBe(1);
  });
});
