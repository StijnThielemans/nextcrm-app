import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/** ProjectLeaderWindow.export_pdf page fit, in PDF points. */
export function photoPageBox(imageWidth: number, imageHeight: number) {
  const landscape = imageWidth >= imageHeight;
  const pw = landscape ? 842 : 595;
  const ph = landscape ? 595 : 842;
  const margin = 22;
  const headerH = 22;
  const footerH = 18;
  const availW = pw - 2 * margin;
  const availH = ph - 2 * margin - headerH - footerH;
  const scale = Math.min(availW / Math.max(1, imageWidth), availH / Math.max(1, imageHeight));
  const dw = imageWidth * scale;
  const dh = imageHeight * scale;
  return {
    pw,
    ph,
    margin,
    ox: (pw - dw) / 2,
    oy: margin + headerH + (availH - dh) / 2,
    dw,
    dh,
    scale,
  };
}

/** Desktop keeps the part after the last " - " of a calculatie project name. */
export function pdfProjectLabel(projectName: string): string {
  const name = projectName.trim();
  if (!name.includes(" - ")) return name;
  return name.slice(name.lastIndexOf(" - ") + 3).trim() || name;
}

export function numberedPdfName(projectName: string, projectNumber: string, scope?: "offerte" | "projectleiding"): string {
  const label = pdfProjectLabel(projectName) || projectNumber.trim() || "Project";
  const cleaned = label.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim() || "Project";
  if (scope === "offerte") return `Fotos offerte genummerd-${cleaned}.pdf`;
  if (scope === "projectleiding") return `Fotos projectleiding genummerd-${cleaned}.pdf`;
  return `Fotos genummerd-${cleaned}.pdf`;
}

export async function buildNumberedPhotoPdf(input: {
  projectName: string;
  pages: { name: string; jpeg: Uint8Array; width: number; height: number }[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Thielemans & Co — Genummerde werffoto's");
  doc.setAuthor("Thielemans & Co");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.2, 0.24, 0.27);
  const muted = rgb(0.4, 0.43, 0.45);
  const stamp = rgb(0.25, 0.29, 0.32);
  const label = pdfProjectLabel(input.projectName);
  for (let index = 0; index < input.pages.length; index += 1) {
    const item = input.pages[index];
    const box = photoPageBox(item.width, item.height);
    const page = doc.addPage([box.pw, box.ph]);
    const image = await doc.embedJpg(item.jpeg);
    page.drawText(`Thielemans & Co | Projectleiding | ${item.name.slice(0, 90)}`, {
      x: box.margin,
      y: box.ph - 17,
      size: 9,
      font,
      color: ink,
    });
    page.drawImage(image, {
      x: box.ox,
      y: box.ph - box.oy - box.dh,
      width: box.dw,
      height: box.dh,
    });
    page.drawText(`Foto ${index + 1} van ${input.pages.length} · RaamStudio Projectleiding`, {
      x: box.margin,
      y: 8,
      size: 7.5,
      font,
      color: muted,
    });
    if (label) {
      page.drawRectangle({ x: 18, y: 5, width: box.pw - 36, height: 19, color: rgb(1, 1, 1) });
      const text = `Project: ${label}`;
      page.drawText(text, {
        x: box.pw - 18 - font.widthOfTextAtSize(text, 8),
        y: 9,
        size: 8,
        font,
        color: stamp,
      });
    }
  }
  return doc.save();
}
