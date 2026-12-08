import { euro } from "@/lib/sales/labels";
import { isKostcategorie, type Kostcategorie } from "./kostcategorie";
import { isOrderSupplier, LOS_BESTELD, type OrderSupplier } from "./order-suppliers";

/** A bestelling file is Verstuurd. Geleverd is the last step, after the order confirmation. */
export const BESTELLING_FILE_STATUS = "SENT";
export const ORDER_DELIVERED_STATUS = "DELIVERED";

const MONTHS: Record<string, number> = {
  januari: 1,
  februari: 2,
  maart: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  augustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  december: 12,
};

/** Verwachte, voorziene or geplande leverdatum. Other dates in the PDF are not used. */
const VERWACHTE_LEVERDATUM = /\b(?:verwachte|voorziene|geplande)\s+leverdatum\b/i;
/** A leverbon states Leverdatum, Leveringsdatum or Afleverdatum, or one of the three labels above. */
const NOTE_LEVERDATUM = /\b(?:(?:geplande|verwachte|voorziene)\s+)?lever(?:ings)?datum\b|\bafleverdatum\b/i;
/** Totaal excl. btw, including “totaal excl BTW”, “excl. btw” and “exclusief btw”. */
const TOTAAL_EXCL_BTW = /\btotaal\s+(?:exclusief|excl\.?)\s*btw\b/i;
const EXCL_BTW = /\b(?:exclusief|excl\.?)\s*btw\b/i;
const INCL_BTW = /\b(?:inclusief|incl\.?)\s*btw\b/i;

export type OrderFollowFile = {
  id: string;
  name: string;
  category: string | null;
  followStatus?: string | null;
  deliveryDate?: string | null;
  supplier?: string | null;
  orderLink?: string | null;
  pdfDate?: string | null;
  pdfPrice?: string | null;
  /** Day the bestelling was filed. Absent means the box shows no sent date. */
  sentDate?: string | null;
};

export type OrderFollowRow = {
  id: string;
  name: string;
  kind: "Bestelling" | "Orderbevestiging" | "Leverbon";
  status: "SENT" | "DELIVERED" | null;
  deliveryDate: string | null;
  supplier: OrderSupplier | null;
  orderLink: string | null;
  pdfDate: string | null;
  pdfPrice: string | null;
  sentDate: string | null;
};

export type OrderFollowSlot = {
  row: OrderFollowRow | null;
  notes: OrderFollowRow[];
};

export type OrderFollowGroup = {
  key: string;
  supplier: OrderSupplier | null;
  loose: boolean;
  order: OrderFollowRow | null;
  confirmations: OrderFollowSlot[];
};

export function isDeliveryDate(value: string | null | undefined): value is string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return false;
  return calendarDate(Number(match[1]), Number(match[2]), Number(match[3])) !== null;
}

/** A new or refiled bestelling becomes Verstuurd. Geleverd stays Geleverd. */
export function statusWhenFilingBestelling(current: string | null | undefined): typeof BESTELLING_FILE_STATUS | null {
  if (current === BESTELLING_FILE_STATUS || current === ORDER_DELIVERED_STATUS) return null;
  return BESTELLING_FILE_STATUS;
}

export function deliveryDateFromTags(tags: unknown): string | null {
  if (!tags || typeof tags !== "object" || Array.isArray(tags)) return null;
  const value = (tags as { orderDeliveryDate?: unknown }).orderDeliveryDate;
  const raw = typeof value === "string" ? value : null;
  return isDeliveryDate(raw) ? raw : null;
}

function tagString(tags: unknown, key: string): string | null {
  if (!tags || typeof tags !== "object" || Array.isArray(tags)) return null;
  const value = (tags as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Calendar day in Europe/Brussels. */
export function filingDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Stored sent day, or the day the file was created. Nothing is filled in when both are missing. */
export function bestellingSentDate(stored: string | null | undefined, createdAt?: Date | string | null): string | null {
  if (isDeliveryDate(stored)) return stored;
  if (createdAt == null || createdAt === "") return null;
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  const day = filingDay(date);
  return isDeliveryDate(day) ? day : null;
}

/** Supplier, cost category, link, PDF date and PDF price stored on the document. Nothing is filled in when a key is absent. */
export function orderMetaFromTags(tags: unknown): {
  supplier: OrderSupplier | null;
  costCategory: Kostcategorie | null;
  orderLink: string | null;
  pdfDate: string | null;
  pdfPrice: string | null;
  deliveryDate: string | null;
  sentDate: string | null;
} {
  const supplier = tagString(tags, "orderSupplier");
  const costCategory = tagString(tags, "orderCostCategory")?.trim() ?? null;
  const link = tagString(tags, "orderLink");
  const price = tagString(tags, "orderPdfPrice");
  const pdfDate = tagString(tags, "orderPdfDate");
  const sent = tagString(tags, "orderSentDate");
  return {
    supplier: isOrderSupplier(supplier) ? supplier : null,
    costCategory: isKostcategorie(costCategory) ? costCategory : null,
    orderLink: link === LOS_BESTELD || (link != null && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(link)) ? link : null,
    pdfDate: isDeliveryDate(pdfDate) ? pdfDate : null,
    pdfPrice: price && /^\d+\.\d{2}$/.test(price) ? price : null,
    deliveryDate: deliveryDateFromTags(tags),
    sentDate: isDeliveryDate(sent) ? sent : null,
  };
}

function copyTags(tags: unknown): Record<string, unknown> {
  if (tags && typeof tags === "object" && !Array.isArray(tags)) return { ...(tags as Record<string, unknown>) };
  if (Array.isArray(tags)) return { items: tags };
  return {};
}

export function tagsWithDeliveryDate(tags: unknown, date: string): Record<string, unknown> {
  return { ...copyTags(tags), orderDeliveryDate: date };
}

export function tagsWithSupplier(tags: unknown, supplier: OrderSupplier): Record<string, unknown> {
  return { ...copyTags(tags), orderSupplier: supplier };
}

export function tagsWithCostCategory(tags: unknown, category: Kostcategorie): Record<string, unknown> {
  return { ...copyTags(tags), orderCostCategory: category };
}

/** Writes a price excl. btw only when the PDF stated one. Other tag keys stay. */
export function tagsWithOrderPrice(tags: unknown, price: string): Record<string, unknown> {
  const base = copyTags(tags);
  if (/^\d+\.\d{2}$/.test(price)) base.orderPdfPrice = price;
  return base;
}

export function tagsWithOrderLink(tags: unknown, orderLink: string): Record<string, unknown> {
  return { ...copyTags(tags), orderLink };
}

/** Writes the filing day once. A day already stored on the bestelling stays. */
export function tagsWithSentDate(tags: unknown, date: string): Record<string, unknown> {
  const base = copyTags(tags);
  const current = tagString(base, "orderSentDate");
  if (isDeliveryDate(current) || !isDeliveryDate(date)) return base;
  return { ...base, orderSentDate: date };
}

/** Writes a date or price only when the PDF stated one. Other tag keys stay. */
export function tagsWithConfirmationFacts(
  tags: unknown,
  facts: { date: string | null; price: string | null },
): Record<string, unknown> {
  const base = copyTags(tags);
  if (facts.date && isDeliveryDate(facts.date)) base.orderPdfDate = facts.date;
  else delete base.orderPdfDate;
  if (facts.price && /^\d+\.\d{2}$/.test(facts.price)) base.orderPdfPrice = facts.price;
  else delete base.orderPdfPrice;
  return base;
}

function calendarDate(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateIn(line: string): string | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(line);
  if (iso) {
    const found = calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (found) return found;
  }
  const numeric = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/.exec(line);
  if (numeric) {
    const year = numeric[3].length === 2 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
    const found = calendarDate(year, Number(numeric[2]), Number(numeric[1]));
    if (found) return found;
  }
  const named = /\b(\d{1,2})\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)\s+(\d{4})\b/i.exec(line);
  if (!named) return null;
  return calendarDate(Number(named[3]), MONTHS[named[2].toLowerCase()] ?? 0, Number(named[1]));
}

function withoutMoney(line: string): string {
  return line
    .replace(/(?:€|eur)\s*[-−]?\d[\d.\s]*(?:,\d{2})?/gi, "")
    .replace(/[-−]?\d{1,3}(?:\.\d{3})+,\d{2}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function pdfLines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.replace(/\u00a0/g, " ").trim()).filter(Boolean);
}

export type PdfTextPiece = { text: string; x: number; y: number };

/** Words this close in PDF y share a line. A larger y is higher on the page. */
const PDF_LINE_Y = 2.5;

/**
 * Puts words that sit on the same printed line together, left to right.
 * A value in the right column stays with its label instead of a date or amount above it.
 */
export function joinPdfTextLines(items: readonly PdfTextPiece[]): string {
  const words = items
    .map((item) => ({ text: item.text.replace(/\u00a0/g, " ").trim(), x: item.x, y: item.y }))
    .filter((item) => item.text.length > 0)
    .sort((left, right) => right.y - left.y || left.x - right.x);
  const lines: { y: number; words: { text: string; x: number }[] }[] = [];
  for (const word of words) {
    const line = lines.at(-1);
    if (line && Math.abs(line.y - word.y) <= PDF_LINE_Y) line.words.push({ text: word.text, x: word.x });
    else lines.push({ y: word.y, words: [{ text: word.text, x: word.x }] });
  }
  return lines
    .map((line) => line.words.sort((left, right) => left.x - right.x).map((word) => word.text).join(" "))
    .join("\n");
}

/** Lines that name Verwachte, Voorziene or Geplande leverdatum. Other delivery wording is left out. */
export function deliveryHintsFromText(text: string): { date: string | null; lines: string[] } {
  const raw = pdfLines(text);
  const lines: string[] = [];
  let date: string | null = null;
  for (let index = 0; index < raw.length; index += 1) {
    const line = raw[index] ?? "";
    if (!VERWACHTE_LEVERDATUM.test(line)) continue;
    const shown = withoutMoney(line).slice(0, 160);
    if (shown) lines.push(shown);
    if (!date) date = dateIn(line) ?? dateIn(raw[index + 1] ?? "");
    if (lines.length >= 4) break;
  }
  return { date, lines };
}

const MONEY = /(?:€|eur)?\s*(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})\s*(?:€|eur)?/gi;

function moneyAmount(raw: string): string | null {
  if (/^\d+\.\d{2}$/.test(raw)) return raw;
  const normalized = raw.replace(/\./g, "").replace(",", ".");
  return /^\d+\.\d{2}$/.test(normalized) ? normalized : null;
}

function amountOn(line: string): string | null {
  const found: string[] = [];
  for (const match of line.matchAll(MONEY)) {
    const parsed = moneyAmount(match[1] ?? "");
    if (parsed) found.push(parsed);
  }
  return found.at(-1) ?? null;
}

function isAmountLine(line: string): boolean {
  if (!amountOn(line)) return false;
  const rest = line
    .replace(/€/g, "")
    .replace(/eur/gi, "")
    .replace(/\d{1,3}(?:\.\d{3})+,\d{2}/g, "")
    .replace(/\d+,\d{2}/g, "")
    .replace(/\d+\.\d{2}/g, "")
    .replace(/[\s.:;\-–]/g, "");
  return rest.length === 0;
}

type ExclHit = { rank: number; index: number; length: number };

/** A totaal-excl label wins. A bare “excl. btw” or “exclusief btw” counts only when the line is that label. */
function exclHit(line: string): ExclHit | null {
  const totaal = TOTAAL_EXCL_BTW.exec(line);
  if (totaal) return { rank: 2, index: totaal.index, length: totaal[0].length };
  const bare = EXCL_BTW.exec(line);
  if (!bare) return null;
  const rest = line
    .replace(EXCL_BTW, "")
    .replace(/€/g, "")
    .replace(/\beur\b/gi, "")
    .replace(/\b(?:prijs|bedrag|netto)\b/gi, "")
    .replace(/\d{1,3}(?:\.\d{3})+,\d{2}/g, "")
    .replace(/\d+,\d{2}/g, "")
    .replace(/\d+\.\d{2}/g, "")
    .replace(/[\s.:;\-–]/g, "");
  if (rest.length > 0) return null;
  return { rank: 1, index: bare.index, length: bare[0].length };
}

function amountBesideLabel(line: string, hit: ExclHit): string | null {
  const after = line.slice(hit.index + hit.length);
  const incl = INCL_BTW.exec(after);
  const region = incl ? after.slice(0, incl.index) : after;
  return amountOn(region) ?? amountOn(line.slice(0, hit.index));
}

function confirmationPrice(lines: readonly string[]): string | null {
  let bestRank = 0;
  let best: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const hit = exclHit(line);
    if (!hit) continue;
    const next = lines[index + 1] ?? "";
    const nextIsAmount = isAmountLine(next) && !exclHit(next) && !INCL_BTW.test(next);
    const amount = amountBesideLabel(line, hit) ?? (nextIsAmount ? amountOn(next) : null);
    if (!amount) continue;
    if (hit.rank >= bestRank) {
      bestRank = hit.rank;
      best = amount;
    }
  }
  return best;
}

function labeledDate(lines: readonly string[], label: RegExp): string | null {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (!label.test(line)) continue;
    const found = dateIn(line) ?? dateIn(lines[index + 1] ?? "");
    if (found) return found;
  }
  return null;
}

function confirmationDate(lines: readonly string[]): string | null {
  return labeledDate(lines, VERWACHTE_LEVERDATUM);
}

/**
 * Delivery date printed on a leverbon. Orderdatum, factuurdatum and a bare datum are not used.
 */
export function deliveryNoteDateFromText(text: string): string | null {
  return labeledDate(pdfLines(text), NOTE_LEVERDATUM);
}

/**
 * Totaal excl. btw and Verwachte, Voorziene or Geplande leverdatum, only when those labels are in the file.
 * Another total or another date is not used. Line quantities are not added up into a price.
 */
export function confirmationFactsFromText(text: string): { date: string | null; price: string | null } {
  const lines = pdfLines(text);
  return { date: confirmationDate(lines), price: confirmationPrice(lines) };
}

export function shownOrderPrice(value: string | null | undefined): string | null {
  if (!value || !/^\d+\.\d{2}$/.test(value)) return null;
  return euro(Number(value));
}

/** Geleverd needs a real delivery date, and only once. */
export function canMarkOrderDelivered(date: string | null | undefined, delivered: boolean): boolean {
  return !delivered && isDeliveryDate(date);
}

/**
 * Drops only Geleverd. The patch never carries tags, so the effective date and
 * every other stored order date stay on the file.
 */
export function deliveryUndoData(status: string | null | undefined): { status: null } | null {
  if (status !== ORDER_DELIVERED_STATUS) return null;
  return { status: null };
}

/** Same document after the confirmation is undone. Dates on `tags` are not rewritten. */
export function documentAfterDeliveryUndo<T extends { status: string | null }>(document: T): T {
  const data = deliveryUndoData(document.status);
  if (!data) return document;
  return { ...document, ...data };
}

function knownPrice(value: string | null | undefined): string | null {
  return value && /^\d+\.\d{2}$/.test(value) ? value : null;
}

function knownLink(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value === LOS_BESTELD) return LOS_BESTELD;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
}

/** Bestellingen are Verstuurd. Orderbevestigingen stay open until Geleverd. */
export function orderFollowRows(documents: readonly OrderFollowFile[]): OrderFollowRow[] {
  const rows: OrderFollowRow[] = [];
  for (const document of documents) {
    const supplier = isOrderSupplier(document.supplier) ? document.supplier : null;
    const shared = {
      supplier,
      orderLink: knownLink(document.orderLink),
      pdfDate: isDeliveryDate(document.pdfDate) ? document.pdfDate : null,
      pdfPrice: knownPrice(document.pdfPrice),
      sentDate: document.category === "BESTELLINGEN" && isDeliveryDate(document.sentDate) ? document.sentDate : null,
    };
    if (document.category === "BESTELLINGEN") {
      rows.push({
        id: document.id,
        name: document.name,
        kind: "Bestelling",
        status: document.followStatus === ORDER_DELIVERED_STATUS ? ORDER_DELIVERED_STATUS : BESTELLING_FILE_STATUS,
        deliveryDate: null,
        ...shared,
      });
      continue;
    }
    if (document.category === "LEVERBONNEN") {
      rows.push({
        id: document.id,
        name: document.name,
        kind: "Leverbon",
        status: document.followStatus === ORDER_DELIVERED_STATUS ? ORDER_DELIVERED_STATUS : null,
        deliveryDate: isDeliveryDate(document.deliveryDate) ? document.deliveryDate : null,
        ...shared,
      });
      continue;
    }
    if (document.category !== "ORDERBEVESTIGING") continue;
    rows.push({
      id: document.id,
      name: document.name,
      kind: "Orderbevestiging",
      status: document.followStatus === ORDER_DELIVERED_STATUS ? ORDER_DELIVERED_STATUS : null,
      deliveryDate: isDeliveryDate(document.deliveryDate) ? document.deliveryDate : null,
      ...shared,
    });
  }
  return rows;
}

function notesFor(confirmationId: string, notes: readonly OrderFollowRow[], used: Set<string>): OrderFollowRow[] {
  const linked = notes.filter((note) => note.orderLink === confirmationId);
  for (const note of linked) used.add(note.id);
  return linked;
}

/** Bestelling, then the confirmations that point at it, then the leverbonnen that point at those. */
export function orderFollowGroups(documents: readonly OrderFollowFile[]): OrderFollowGroup[] {
  const rows = orderFollowRows(documents);
  const orders = rows.filter((row) => row.kind === "Bestelling");
  const confirmations = rows.filter((row) => row.kind === "Orderbevestiging");
  const notes = rows.filter((row) => row.kind === "Leverbon");
  const usedConfirmations = new Set<string>();
  const usedNotes = new Set<string>();
  const slot = (row: OrderFollowRow): OrderFollowSlot => {
    usedConfirmations.add(row.id);
    return { row, notes: notesFor(row.id, notes, usedNotes) };
  };
  const groups: OrderFollowGroup[] = orders.map((order) => ({
    key: order.id,
    supplier: order.supplier,
    loose: false,
    order,
    confirmations: confirmations.filter((row) => row.orderLink === order.id).map(slot),
  }));
  const loose = confirmations.filter((row) => row.orderLink === LOS_BESTELD);
  if (loose.length > 0) {
    groups.push({
      key: LOS_BESTELD,
      supplier: null,
      loose: true,
      order: null,
      confirmations: loose.map(slot),
    });
  }
  for (const row of confirmations) {
    if (usedConfirmations.has(row.id)) continue;
    groups.push({ key: row.id, supplier: null, loose: false, order: null, confirmations: [slot(row)] });
  }
  const orphan = notes.filter((row) => !usedNotes.has(row.id));
  if (orphan.length > 0) {
    groups.push({
      key: "leverbon",
      supplier: null,
      loose: false,
      order: null,
      confirmations: [{ row: null, notes: orphan }],
    });
  }
  return groups;
}
