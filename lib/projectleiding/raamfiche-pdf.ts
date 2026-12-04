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
  /** A window marked OK on the checklist stays out of the fiche pages. */
  ok?: boolean;
};

export type RaamficheChecklistRow = {
  number: string;
  ok: boolean;
  notes: string;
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

/** Three stored windows on each landscape page. A short last page keeps only the windows that exist. */
export const RAAMFICHE_WINDOWS_PER_PAGE = 3;

/**
 * Landscape pages with three window fiches each.
 * Pictures are only the crops and the site photo that were already on the fiche.
 */
export async function buildRaamfichePdf(input: {
  projectLabel: string;
  pages: RaamfichePdfPage[];
  checklist?: readonly RaamficheChecklistRow[];
}): Promise<Uint8Array | null> {
  const windows = input.pages.filter((page) => page.ok !== true);
  const checklist = (input.checklist ?? []).filter((row) => row.number.trim());
  if (windows.length === 0 && checklist.length === 0) return null;
  const doc = await PDFDocument.create();
  doc.setTitle("Thielemans & Co — Raamfiches");
  doc.setAuthor("Thielemans & Co");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.2, 0.24, 0.27);
  const muted = rgb(0.4, 0.43, 0.45);
  const label = pdfSafe(input.projectLabel);
  const rowH = 168;
  const rowGap = 6;
  const header = 36;
  for (let start = 0; start < windows.length; start += RAAMFICHE_WINDOWS_PER_PAGE) {
    const group = windows.slice(start, start + RAAMFICHE_WINDOWS_PER_PAGE);
    const page = doc.addPage([PAGE_W, PAGE_H]);
    if (label) {
      page.drawText(label, { x: MARGIN, y: PAGE_H - 22, size: 10, font: bold, color: ink, maxWidth: PAGE_W - MARGIN * 2 });
    }
    for (let index = 0; index < group.length; index += 1) {
      const fiche = group[index];
      if (!fiche) continue;
      const top = PAGE_H - header - index * (rowH + rowGap);
      const bottom = top - rowH;
      const title = pdfSafe(`Raam ${fiche.number}`) || "Raam";
      page.drawText(title, { x: MARGIN, y: top - 14, size: 11, font: bold, color: ink, maxWidth: 100 });
      const place = pdfSafe(fiche.place);
      if (place) {
        page.drawText(place, { x: MARGIN, y: top - 26, size: 7, font, color: muted, maxWidth: 100 });
      }
      const note = pdfSafe(fiche.note);
      page.drawText(note ? `Opmerking: ${note}` : "Opmerking:", {
        x: MARGIN,
        y: top - 40,
        size: 7,
        font,
        color: ink,
        maxWidth: 100,
      });
      const pictures = fiche.pictures.filter((picture) => picture.jpeg.length > 0 && picture.width > 0 && picture.height > 0);
      const picturesLeft = MARGIN + 112;
      const picturesRight = PAGE_W - MARGIN;
      if (pictures.length === 0) continue;
      const gap = 6;
      const cellW = (picturesRight - picturesLeft - gap * (pictures.length - 1)) / pictures.length;
      const imageTop = top - 16;
      const imageBottom = bottom + 6;
      const maxH = Math.max(1, imageTop - imageBottom);
      for (let pictureIndex = 0; pictureIndex < pictures.length; pictureIndex += 1) {
        const picture = pictures[pictureIndex];
        if (!picture) continue;
        const x = picturesLeft + pictureIndex * (cellW + gap);
        page.drawText(pdfSafe(picture.title), { x, y: top - 10, size: 7, font, color: ink, maxWidth: cellW });
        const image = await doc.embedJpg(picture.jpeg);
        const scale = Math.min(cellW / picture.width, maxH / picture.height);
        const dw = picture.width * scale;
        const dh = picture.height * scale;
        page.drawImage(image, {
          x,
          y: imageBottom + Math.max(0, maxH - dh),
          width: dw,
          height: dh,
        });
      }
    }
  }
  addChecklistPages(doc, font, bold, ink, checklist);
  return doc.save();
}

export function addChecklistPages(
  doc: PDFDocument,
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
  bold: Awaited<ReturnType<PDFDocument["embedFont"]>>,
  ink: ReturnType<typeof rgb>,
  rows: readonly RaamficheChecklistRow[],
) {
  if (rows.length === 0) return;
  const width = 595;
  const height = 842;
  const perPage = 32;
  const green = rgb(0.1, 0.42, 0.25);
  const line = rgb(0.78, 0.81, 0.83);
  for (let start = 0; start < rows.length; start += perPage) {
    const page = doc.addPage([width, height]);
    page.drawText("CHECKLIST NA PLAATSING", { x: 28, y: height - 34, size: 14, font: bold, color: ink });
    page.drawText("Controle per raamnummer", { x: 28, y: height - 48, size: 8, font, color: ink });
    let y = height - 70;
    page.drawText("Raamnummer", { x: 32, y, size: 8, font: bold, color: ink });
    page.drawText("OK", { x: 150, y, size: 8, font: bold, color: ink });
    page.drawText("Opmerking", { x: 200, y, size: 8, font: bold, color: ink });
    y -= 8;
    page.drawLine({ start: { x: 28, y }, end: { x: 567, y }, thickness: 1, color: line });
    for (const row of rows.slice(start, start + perPage)) {
      y -= 20;
      page.drawText(pdfSafe(row.number), { x: 32, y, size: 8, font, color: ink, maxWidth: 110 });
      page.drawRectangle({ x: 150, y: y - 2, width: 10, height: 10, borderWidth: 0.7, borderColor: ink });
      if (row.ok) {
        page.drawLine({ start: { x: 152, y: y + 2 }, end: { x: 155, y: y - 1 }, thickness: 1.2, color: green });
        page.drawLine({ start: { x: 155, y: y - 1 }, end: { x: 159, y: y + 6 }, thickness: 1.2, color: green });
      }
      const notes = pdfSafe(row.notes);
      if (notes) page.drawText(notes, { x: 200, y, size: 8, font, color: ink, maxWidth: 350 });
    }
  }
}
