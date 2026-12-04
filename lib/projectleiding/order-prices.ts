import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { PDFDocument, rgb } from "pdf-lib";

export type PriceWord = {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type PriceRect = { x: number; y: number; w: number; h: number };

const LABEL = /^(?:prijs|eenheidsprijs|totaal|subtotaal|btw|korting|bedrag|excl\.?|incl\.?|belasting|netto|bruto|amount|unitprice|total)$/i;
const AMOUNT = /^(?:[-−]?\d{1,3}(?:[. ]\d{3})*(?:,\d{2})|[-−]?\d+(?:[,.]\d{2}))$/;
const CURRENCY = /^(?:€|eur|\$|usd|£|gbp)$/i;
const GLUED = /^(?:€|eur|\$|usd|£|gbp)\s*(.+)$/i;

function tokenOf(value: string): string {
  return value.trim().replace(/[:;]+$/g, "");
}

function isAmount(token: string): boolean {
  if (AMOUNT.test(token)) return true;
  const glued = GLUED.exec(token);
  return Boolean(glued && AMOUNT.test(glued[1] ?? ""));
}

/**
 * Rectangles that cover monetary amounts on a line that has a currency or a price label.
 * Dimensions, integer counts and article numbers stay visible.
 */
export function priceMaskRects(
  words: readonly PriceWord[],
  pageWidth: number,
  pageHeight: number,
): PriceRect[] {
  const sorted = [...words].sort((left, right) => right.y - left.y || left.x - right.x);
  const lines: PriceWord[][] = [];
  for (const word of sorted) {
    const line = lines.find((items) => Math.abs((items[0]?.y ?? word.y) - word.y) <= 2.5);
    if (line) line.push(word);
    else lines.push([word]);
  }
  const rects: PriceRect[] = [];
  for (const line of lines) {
    line.sort((left, right) => left.x - right.x);
    const tokens = line.map((word) => tokenOf(word.text));
    const priced = tokens.some((token) => CURRENCY.test(token) || LABEL.test(token) || GLUED.test(token));
    if (!priced) continue;
    for (let index = 0; index < line.length; index += 1) {
      const word = line[index];
      const token = tokens[index] ?? "";
      if (!word || !isAmount(token)) continue;
      const height = word.h > 0 ? word.h : 8;
      const width = word.w > 0 ? word.w : Math.max(8, token.length * height * 0.5);
      const x = Math.max(0, word.x - 0.4);
      const y = Math.max(0, word.y - height * 0.25 - 0.35);
      const right = Math.min(pageWidth, word.x + width + 0.4);
      const top = Math.min(pageHeight, y + height + 0.7);
      if (right <= x || top <= y) continue;
      rects.push({ x, y, w: right - x, h: top - y });
    }
  }
  return rects;
}

type PdfTextItem = {
  str?: string;
  width?: number;
  height?: number;
  transform?: number[];
};

type PdfPage = {
  getViewport: (params: { scale: number }) => { width: number; height: number };
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
  getRotation?: () => { angle: number };
};

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};

async function loadPdfjs() {
  const fromApp = createRequire(path.join(process.cwd(), "package.json"));
  const fromPdfParse = createRequire(fromApp.resolve("pdf-parse"));
  const load = new Function("specifier", "return import(specifier)") as (
    specifier: string,
  ) => Promise<{
    getDocument: (params: Record<string, unknown>) => { promise: Promise<PdfDocument> };
  }>;
  return load(pathToFileURL(fromPdfParse.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href);
}

async function readPriceWords(bytes: Uint8Array): Promise<Map<number, { words: PriceWord[]; rotated: boolean }>> {
  const found = new Map<number, { words: PriceWord[]; rotated: boolean }>();
  const pdfjs = await loadPdfjs();
  const fontRoot = path.dirname(createRequire(createRequire(path.join(process.cwd(), "package.json")).resolve("pdf-parse")).resolve("pdfjs-dist/package.json"));
  const doc = await pdfjs.getDocument({
    data: bytes,
    disableWorker: true,
    isEvalSupported: false,
    standardFontDataUrl: pathToFileURL(path.join(fontRoot, "standard_fonts") + path.sep).href,
  }).promise;
  try {
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const rotation = page.getRotation?.().angle ?? 0;
      const content = await page.getTextContent();
      const words: PriceWord[] = [];
      for (const item of content.items) {
        const text = item.str?.trim();
        const transform = item.transform;
        if (!text || !transform || transform.length < 6) continue;
        const height = typeof item.height === "number" && item.height > 0
          ? item.height
          : Math.abs(transform[3] ?? 0) || 8;
        const width = typeof item.width === "number" && item.width > 0
          ? item.width
          : Math.max(8, text.length * height * 0.5);
        words.push({
          text,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          w: width,
          h: height,
        });
      }
      found.set(pageNumber, { words, rotated: rotation !== 0 });
    }
  } finally {
    await doc.destroy().catch(() => undefined);
  }
  return found;
}

/**
 * White rectangles over monetary amounts on a copy.
 * The stored original is not modified. A rotated page that still contains an amount
 * is refused, because the overlay would not sit on the amount.
 */
export async function maskOrderPrices(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const source = await PDFDocument.load(bytes);
    const pages = await readPriceWords(bytes);
    for (let index = 0; index < source.getPageCount(); index += 1) {
      const info = pages.get(index + 1);
      if (!info) continue;
      const page = source.getPage(index);
      const { width, height } = page.getSize();
      const rects = priceMaskRects(info.words, width, height);
      if (info.rotated && rects.length > 0) return null;
      if (info.rotated) continue;
      for (const rect of rects) {
        page.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.w,
          height: rect.h,
          color: rgb(1, 1, 1),
          borderWidth: 0,
        });
      }
    }
    return source.save();
  } catch {
    return null;
  }
}
