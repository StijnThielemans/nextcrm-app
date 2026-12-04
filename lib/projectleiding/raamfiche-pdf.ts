import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { pdfProjectLabel } from "./werffoto-pdf";

const PAGE_W = 842;
const PAGE_H = 595;
const MARGIN = 28;

export type RaamfichePdfPicture = {
  title: string;
  jpeg: Uint8Array;
  width: number;
  height: number;
};

export type RaamfichePdfPage = {
  number: string;
  place: string;
  note: string;
  pictures: RaamfichePdfPicture[];
};

/** Keep text inside the standard PDF font. Missing glyphs are dropped, not replaced with made-up words. */
export function pdfSafe(value: string): string {
  let out = "";
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code === 9 || code === 10) {
      out += " ";
      continue;
    }
    if (code < 32 || code === 127 || code > 255) continue;
    out += char;
  }
  return out.replace(/[ ]{2,}/g, " ").trim();
}

export function raamfichePdfName(projectName: string, projectNumber: string): string {
  const label = pdfProjectLabel(projectName) || projectNumber.trim() || "Project";
  const cleaned = label.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim() || "Project";
  return `Raamfiches-${cleaned}.pdf`;
}

/**
 * One landscape page per stored window.
 * Pictures are only the crops and the site photo that were already on the fiche.
 */
export async function buildRaamfichePdf(input: {
  projectLabel: string;
  pages: RaamfichePdfPage[];
}): Promise<Uint8Array | null> {
  if (input.pages.length === 0) return null;
  const doc = await PDFDocument.create();
  doc.setTitle("Thielemans & Co — Raamfiches");
  doc.setAuthor("Thielemans & Co");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.2, 0.24, 0.27);
  const muted = rgb(0.4, 0.43, 0.45);
  const label = pdfSafe(input.projectLabel);
  for (const fiche of input.pages) {
    const page = doc.addPage([PAGE_W, PAGE_H]);
    const title = pdfSafe(`Raam ${fiche.number}`) || "Raam";
    page.drawText(title, { x: MARGIN, y: PAGE_H - 36, size: 14, font: bold, color: ink });
    const place = pdfSafe(fiche.place);
    if (place) {
      const titleWidth = bold.widthOfTextAtSize(title, 14);
      page.drawText(place, {
        x: MARGIN + titleWidth + 10,
        y: PAGE_H - 34,
        size: 10,
        font,
        color: muted,
        maxWidth: PAGE_W - MARGIN * 2 - titleWidth - 10,
      });
    }
    if (label) {
      page.drawText(label, { x: MARGIN, y: PAGE_H - 52, size: 9, font, color: muted });
    }
    const pictures = fiche.pictures.filter((picture) => picture.jpeg.length > 0 && picture.width > 0 && picture.height > 0);
    const top = PAGE_H - 64;
    const bottom = 78;
    const gap = 10;
    if (pictures.length > 0) {
      const cellW = (PAGE_W - MARGIN * 2 - gap * (pictures.length - 1)) / pictures.length;
      const maxH = top - bottom - 16;
      for (let index = 0; index < pictures.length; index += 1) {
        const picture = pictures[index];
        const x = MARGIN + index * (cellW + gap);
        page.drawText(pdfSafe(picture.title), { x, y: top - 11, size: 8, font, color: ink });
        const image = await doc.embedJpg(picture.jpeg);
        const scale = Math.min(cellW / picture.width, maxH / picture.height);
        const dw = picture.width * scale;
        const dh = picture.height * scale;
        page.drawImage(image, {
          x,
          y: bottom + Math.max(0, maxH - dh),
          width: dw,
          height: dh,
        });
      }
    }
    const note = pdfSafe(fiche.note);
    page.drawText(note ? `Opmerking: ${note}` : "Opmerking:", {
      x: MARGIN,
      y: 40,
      size: 9,
      font,
      color: ink,
      maxWidth: PAGE_W - MARGIN * 2,
    });
  }
  return doc.save();
}
