import sharp from "sharp";
import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef, decodePDFRawStream } from "pdf-lib";
import { numberedPdfDocument } from "../werffoto-archive";
import { buildNumberedPhotoPdf, numberedPdfCopy, numberedPdfName } from "../werffoto-pdf";

async function pdfText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  const parts: string[] = [doc.getTitle() ?? ""];
  for (const page of doc.getPages()) {
    try {
      const contents = page.node.lookup(PDFName.of("Contents"));
      const listed = contents instanceof PDFArray ? contents.asArray() : [contents];
      for (const item of listed) {
        const stream = item instanceof PDFRef ? page.node.context.lookup(item) : item;
        if (!(stream instanceof PDFRawStream)) continue;
        const source = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
        parts.push(source.replace(/<([0-9A-Fa-f]+)>/g, (_match, hex: string) => Buffer.from(hex, "hex").toString("latin1")));
      }
    } catch {
      // An empty document has no content stream.
    }
  }
  return parts.join("\n");
}

describe("genummerde werffoto-pdf", () => {
  it("keeps the projectleiding page chrome and names an offerte pdf apart", () => {
    expect(numberedPdfCopy("projectleiding")).toMatchObject({
      heading: "Projectleiding",
      stampPrefix: "Project",
    });
    expect(numberedPdfCopy("offerte").heading).toBe("Offerte");
    expect(numberedPdfCopy("offerte").footerProduct).toBe("RaamStudio Offerte");
    expect(numberedPdfName("Renovatie - Janssen", "OFF-1", "offerte")).toBe("Fotos offerte genummerd-Janssen.pdf");
  });

  it("draws only the photos it is given, with no prices", async () => {
    const emptyText = await pdfText(await buildNumberedPhotoPdf({ projectName: "Renovatie - Janssen", scope: "offerte", pages: [] }));
    expect(emptyText).not.toContain("gevel.jpg");
    expect(emptyText).not.toMatch(/€|prijs|price/i);

    const jpeg = await sharp({
      create: { width: 8, height: 4, channels: 3, background: { r: 180, g: 190, b: 200 } },
    }).jpeg().toBuffer();
    const bytes = await buildNumberedPhotoPdf({
      projectName: "Renovatie - Janssen",
      scope: "offerte",
      pages: [
        { name: "gevel.jpg", jpeg, width: 8, height: 4 },
        { name: "achter.jpg", jpeg, width: 8, height: 4 },
      ],
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getTitle()).toContain("offerte");
    const text = await pdfText(bytes);
    expect(text).toContain("gevel.jpg");
    expect(text).toContain("achter.jpg");
    expect(text).toContain("Offerte");
    expect(text).toContain("Offerte: Janssen");
    expect(text).not.toContain("Projectleiding");
    expect(text).not.toMatch(/€|prijs|price/i);

    const projectBytes = await buildNumberedPhotoPdf({
      projectName: "Nieuwbouw - Peeters",
      pages: [{ name: "werf.jpg", jpeg, width: 8, height: 4 }],
    });
    const projectText = await pdfText(projectBytes);
    expect((await PDFDocument.load(projectBytes)).getPageCount()).toBe(1);
    expect(projectText).toContain("Projectleiding");
    expect(projectText).toContain("Project: Peeters");
    expect(projectText).toContain("werf.jpg");
    expect(projectText).not.toContain("RaamStudio Offerte");
  });

  it("finds the saved offerte pdf and ignores the projectleiding one", () => {
    const documents = [
      { id: "photo", description: "Werffoto's offerte", document_name: "gevel.jpg" },
      { id: "project", description: "Genummerde werffoto's projectleiding", document_name: "project.pdf" },
      { id: "offerte", description: "Genummerde werffoto's offerte", document_name: "Fotos offerte genummerd-Janssen.pdf" },
    ];
    expect(numberedPdfDocument(documents, "offerte")?.id).toBe("offerte");
    expect(numberedPdfDocument(documents, "projectleiding")?.id).toBe("project");
    expect(numberedPdfDocument([{ id: "a", description: null }], "offerte")).toBeNull();
  });
});
