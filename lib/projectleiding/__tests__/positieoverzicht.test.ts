import { positieoverzichtFiles } from "../positieoverzicht";

describe("positieoverzicht on the project", () => {
  it("shows only files filed as Positieoverzicht", () => {
    expect(positieoverzichtFiles([
      { id: "1", name: "offerte.pdf", category: "OFFERTE" },
      { id: "2", name: "posities.pdf", category: "POSITIEOVERZICHT" },
      { id: "3", name: "blad.png", category: "POSITIEOVERZICHT" },
      { id: "4", name: "lijst.docx", category: "POSITIEOVERZICHT" },
      { id: "2", name: "posities.pdf", category: "POSITIEOVERZICHT" },
    ])).toEqual([
      { id: "2", name: "posities.pdf", kind: "pdf" },
      { id: "3", name: "blad.png", kind: "image" },
      { id: "4", name: "lijst.docx", kind: "other" },
    ]);
  });

  it("stays empty when nothing was dropped in that folder", () => {
    expect(positieoverzichtFiles([])).toEqual([]);
    expect(positieoverzichtFiles([{ id: "1", name: "positieoverzicht.pdf", category: "PLANNEN" }])).toEqual([]);
  });
});
