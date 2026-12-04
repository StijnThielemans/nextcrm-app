import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

import { filledMaterialRows, type MaterialRow } from "./material-list";
import { addChecklistPages, pdfSafe, type RaamficheChecklistRow } from "./raamfiche-pdf";
import type { CoverLine } from "./werffiche-cover";
import { pdfProjectLabel } from "./werffoto-pdf";

const PAGE_W = 595;
const PAGE_H = 842;

export type WerfficheFile = { name: string; bytes: Uint8Array };

function fit(font: PDFFont, value: string, size: number, width: number): string {
  const safe = pdfSafe(value);
  if (!safe || font.widthOfTextAtSize(safe, size) <= width) return safe;
  let cut = safe;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}...`, size) > width) cut = cut.slice(0, -1);
  return `${cut}...`;
}

function drawCover(doc: PDFDocument, font: PDFFont, bold: PDFFont, lines: readonly CoverLine[]) {
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const ink = rgb(0.15, 0.19, 0.22);
  const muted = rgb(0.36, 0.41, 0.45);
  const line = rgb(0.82, 0.85, 0.87);
  page.drawText("WERFFICHE", { x: 28, y: PAGE_H - 36, size: 16, font: bold, color: ink });
  page.drawText("KLANTGEGEVENS", { x: 28, y: PAGE_H - 52, size: 9, font: bold, color: rgb(0.75, 0.12, 0.14) });
  page.drawLine({ start: { x: 28, y: PAGE_H - 58 }, end: { x: 567, y: PAGE_H - 58 }, thickness: 1.2, color: rgb(0.75, 0.12, 0.14) });
  const notes = lines.filter((item) => item.label === "Opmerkingen / instructies");
  const fields = lines.filter((item) => item.label !== "Opmerkingen / instructies");
  const noteBox = notes.length ? 108 : 0;
  const top = PAGE_H - 72;
  const bottom = 28 + noteBox;
  const usable = Math.max(40, top - bottom);
  const columns = 2;
  const rowCount = Math.max(1, Math.ceil(fields.length / columns));
  const rowH = Math.min(26, usable / rowCount);
  const colW = 264;
  const size = rowH >= 20 ? 8 : 6.5;
  fields.forEach((field, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const x = 28 + column * (colW + 11);
    const y = top - (row + 1) * rowH;
    if (y < bottom - 4) return;
    page.drawText(fit(bold, field.label, 6, colW - 8), { x, y: y + rowH - 9, size: 6, font: bold, color: muted });
    page.drawText(fit(font, field.value, size, colW - 8), { x, y: y + 3, size, font, color: ink });
  });
  if (notes[0]) {
    const y = 24;
    page.drawRectangle({ x: 28, y, width: 539, height: noteBox - 8, borderWidth: 0.4, borderColor: line });
    page.drawText("OPMERKINGEN / INSTRUCTIES", { x: 34, y: y + noteBox - 20, size: 7, font: bold, color: muted });
    const words = pdfSafe(notes[0].value).split(" ");
    let lineText = "";
    let textY = y + noteBox - 34;
    for (const word of words) {
      const next = lineText ? `${lineText} ${word}` : word;
      if (font.widthOfTextAtSize(next, 7) > 520 && lineText) {
        page.drawText(lineText, { x: 34, y: textY, size: 7, font, color: ink });
        textY -= 9;
        lineText = word;
        if (textY < y + 6) break;
      } else {
        lineText = next;
      }
    }
    if (lineText && textY >= y + 6) page.drawText(lineText, { x: 34, y: textY, size: 7, font, color: ink });
  }
  page.drawText("Thielemans & Co", { x: 28, y: 14, size: 7, font, color: muted });
}

function drawMaterials(doc: PDFDocument, font: PDFFont, bold: PDFFont, rows: readonly MaterialRow[]) {
  const filled = filledMaterialRows(rows);
  if (filled.length === 0) return;
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const ink = rgb(0.19, 0.22, 0.24);
  const green = rgb(0.1, 0.42, 0.25);
  page.drawText("MATERIAALLIJST", { x: 28, y: PAGE_H - 36, size: 14, font: bold, color: ink });
  const headers = [
    { label: "Wat mee te nemen", x: 28, w: 170 },
    { label: "Hoeveel", x: 202, w: 52 },
    { label: "Los", x: 258, w: 28 },
    { label: "Gestockeerd", x: 292, w: 110 },
    { label: "Klaar", x: 406, w: 32 },
    { label: "Waar klaar", x: 442, w: 120 },
  ];
  let y = PAGE_H - 58;
  for (const header of headers) {
    page.drawText(header.label, { x: header.x, y, size: 7, font: bold, color: ink });
  }
  y -= 6;
  page.drawLine({ start: { x: 28, y }, end: { x: 567, y }, thickness: 0.8, color: rgb(0.78, 0.81, 0.83) });
  for (const row of filled) {
    y -= 22;
    if (y < 36) break;
    const bring = row.bring ? `${row.label}: ${row.bring}` : row.label;
    page.drawText(fit(font, bring, 8, 168), { x: 28, y, size: 8, font, color: ink });
    page.drawText(fit(font, row.quantity, 8, 48), { x: 202, y, size: 8, font, color: ink });
    page.drawText(fit(font, row.stock, 8, 104), { x: 292, y, size: 8, font, color: ink });
    page.drawText(fit(font, row.place, 8, 116), { x: 442, y, size: 8, font, color: ink });
    if (row.loose) {
      page.drawLine({ start: { x: 260, y: y + 1 }, end: { x: 264, y: y - 2 }, thickness: 1.2, color: green });
      page.drawLine({ start: { x: 264, y: y - 2 }, end: { x: 270, y: y + 6 }, thickness: 1.2, color: green });
    }
    if (row.ready) {
      page.drawLine({ start: { x: 410, y: y + 1 }, end: { x: 414, y: y - 2 }, thickness: 1.2, color: green });
      page.drawLine({ start: { x: 414, y: y - 2 }, end: { x: 420, y: y + 6 }, thickness: 1.2, color: green });
    }
  }
}

function isPdf(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

function imageKind(bytes: Uint8Array): "jpeg" | "png" | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  return null;
}

async function appendPdf(doc: PDFDocument, bytes: Uint8Array) {
  if (!isPdf(bytes)) return;
  const extra = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const copied = await doc.copyPages(extra, extra.getPageIndices());
  for (const page of copied) doc.addPage(page);
}

async function appendImage(doc: PDFDocument, file: WerfficheFile) {
  const kind = imageKind(file.bytes);
  if (!kind) return;
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const caption = fit(font, file.name, 8, 520);
  if (caption) page.drawText(caption, { x: 28, y: PAGE_H - 28, size: 8, font, color: rgb(0.2, 0.24, 0.27) });
  const image = kind === "png" ? await doc.embedPng(file.bytes) : await doc.embedJpg(file.bytes);
  const scale = Math.min(539 / image.width, 760 / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, { x: 28, y: PAGE_H - 40 - height, width, height });
}

/** Cover, then filled materials, checklist, fiches, positie files and order PDFs. */
export async function composeWerffichePdf(input: {
  cover: readonly CoverLine[];
  materials: readonly MaterialRow[];
  checklist: readonly RaamficheChecklistRow[];
  fiches: Uint8Array | null;
  positie: readonly WerfficheFile[];
  orders: readonly WerfficheFile[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Thielemans & Co — Werffiche");
  doc.setAuthor("Thielemans & Co");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.2, 0.24, 0.27);
  drawCover(doc, font, bold, input.cover);
  drawMaterials(doc, font, bold, input.materials);
  addChecklistPages(doc, font, bold, ink, input.checklist);
  if (input.fiches) await appendPdf(doc, input.fiches).catch(() => undefined);
  for (const file of input.positie) {
    if (isPdf(file.bytes)) await appendPdf(doc, file.bytes).catch(() => undefined);
    else await appendImage(doc, file).catch(() => undefined);
  }
  for (const file of input.orders) {
    await appendPdf(doc, file.bytes).catch(() => undefined);
  }
  return doc.save();
}

export function werffichePdfName(projectName: string, projectNumber: string, at: Date, suffix: string): string {
  const label = pdfProjectLabel(projectName) || projectNumber.trim() || "Project";
  const cleaned = label.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim() || "Project";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  const stamp = `${part("year")}${part("month")}${part("day")}-${part("hour")}${part("minute")}${part("second")}`;
  const tail = suffix.replace(/[^a-z0-9]/gi, "").slice(0, 8) || "bestand";
  return `Werffiche-${cleaned}-${stamp}-${tail}.pdf`;
}
