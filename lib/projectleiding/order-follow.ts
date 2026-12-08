import { euro } from "@/lib/sales/labels";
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

const LEVERING = /lever(?:ing|datum|tijd)|aflever|delivery/i;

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
};

export type OrderFollowRow = {
  id: string;
  name: string;
  kind: "Bestelling" | "Orderbevestiging";
  status: "SENT" | "DELIVERED" | null;
  deliveryDate: string | null;
  supplier: OrderSupplier | null;
  orderLink: string | null;
  pdfDate: string | null;
  pdfPrice: string | null;
};

export type OrderFollowGroup = {
  key: string;
  supplier: OrderSupplier | null;
  loose: boolean;
  order: OrderFollowRow | null;
  confirmations: OrderFollowRow[];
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

/** Supplier, link, PDF date and PDF price stored on the document. Nothing is filled in when a key is absent. */
export function orderMetaFromTags(tags: unknown): {
  supplier: OrderSupplier | null;
  orderLink: string | null;
  pdfDate: string | null;
  pdfPrice: string | null;
  deliveryDate: string | null;
} {
  const supplier = tagString(tags, "orderSupplier");
  const link = tagString(tags, "orderLink");
  const price = tagString(tags, "orderPdfPrice");
  const pdfDate = tagString(tags, "orderPdfDate");
  return {
    supplier: isOrderSupplier(supplier) ? supplier : null,
    orderLink: link === LOS_BESTELD || (link != null && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(link)) ? link : null,
    pdfDate: isDeliveryDate(pdfDate) ? pdfDate : null,
    pdfPrice: price && /^\d+\.\d{2}$/.test(price) ? price : null,
    deliveryDate: deliveryDateFromTags(tags),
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

export function tagsWithOrderLink(tags: unknown, orderLink: string): Record<string, unknown> {
  return { ...copyTags(tags), orderLink };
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

/** Dates and lines that the file itself states about delivery. Nothing is filled in when the text has none. */
export function deliveryHintsFromText(text: string): { date: string | null; lines: string[] } {
  const raw = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const lines: string[] = [];
  let date: string | null = null;
  for (let index = 0; index < raw.length; index += 1) {
    const line = raw[index] ?? "";
    if (!LEVERING.test(line)) continue;
    const shown = withoutMoney(line).slice(0, 160);
    if (shown) lines.push(shown);
    if (!date) date = dateIn(line) ?? dateIn(raw[index + 1] ?? "");
    if (lines.length >= 4) break;
  }
  return { date, lines };
}

const ORDER_DATE = /\b(?:order\s*datum|orderdatum|documentdatum|bevestigingsdatum|factuurdatum|datum)\b/i;
const MONEY = /(?:€|eur)?\s*(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})\s*(?:€|eur)?/gi;

function belgianAmount(raw: string): string | null {
  const normalized = raw.replace(/\./g, "").replace(",", ".");
  return /^\d+\.\d{2}$/.test(normalized) ? normalized : null;
}

function amountOn(line: string): string | null {
  const found: string[] = [];
  for (const match of line.matchAll(MONEY)) {
    const parsed = belgianAmount(match[1] ?? "");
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
    .replace(/[\s.:;\-–]/g, "");
  return rest.length === 0;
}

function priceRank(line: string): number {
  if (/regeltotaal|lijntotaal|lijn\s*totaal/i.test(line)) return 0;
  if (/te\s+betalen|totaal\s*incl|eindtotaal|grand\s+total|amount\s+due/i.test(line)) return 4;
  if (/totaalbedrag|orderbedrag|factuurbedrag/i.test(line)) return 3;
  if (/\btotaal\b/i.test(line) && !/subtotaal/i.test(line)) return 2;
  if (/subtotaal|\bnetto\b/i.test(line)) return 1;
  return 0;
}

function confirmationPrice(lines: readonly string[]): string | null {
  let bestRank = 0;
  let best: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const rank = priceRank(line);
    if (rank === 0) continue;
    const next = lines[index + 1] ?? "";
    const amount = amountOn(line) ?? (isAmountLine(next) ? amountOn(next) : null);
    if (!amount) continue;
    if (rank >= bestRank) {
      bestRank = rank;
      best = amount;
    }
  }
  return best;
}

/**
 * Date and price the order confirmation itself states.
 * A missing price stays null. Line quantities are not added up into a price.
 */
export function confirmationFactsFromText(text: string): { date: string | null; price: string | null } {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let date: string | null = null;
  let delivery: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const next = lines[index + 1] ?? "";
    if (LEVERING.test(line)) {
      if (!delivery) delivery = dateIn(line) ?? dateIn(next);
      continue;
    }
    if (!date && ORDER_DATE.test(line)) date = dateIn(line) ?? dateIn(next);
  }
  return { date: date ?? delivery, price: confirmationPrice(lines) };
}

export function shownOrderPrice(value: string | null | undefined): string | null {
  if (!value || !/^\d+\.\d{2}$/.test(value)) return null;
  return euro(Number(value));
}

/** Geleverd needs a real delivery date, and only once. */
export function canMarkOrderDelivered(date: string | null | undefined, delivered: boolean): boolean {
  return !delivered && isDeliveryDate(date);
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

/** Bestelling with the order confirmations that point at it. LOS besteld stands apart. */
export function orderFollowGroups(documents: readonly OrderFollowFile[]): OrderFollowGroup[] {
  const rows = orderFollowRows(documents);
  const orders = rows.filter((row) => row.kind === "Bestelling");
  const confirmations = rows.filter((row) => row.kind === "Orderbevestiging");
  const used = new Set<string>();
  const groups: OrderFollowGroup[] = orders.map((order) => {
    const linked = confirmations.filter((row) => row.orderLink === order.id);
    for (const row of linked) used.add(row.id);
    return { key: order.id, supplier: order.supplier, loose: false, order, confirmations: linked };
  });
  const loose = confirmations.filter((row) => row.orderLink === LOS_BESTELD);
  for (const row of loose) used.add(row.id);
  if (loose.length > 0) {
    groups.push({ key: LOS_BESTELD, supplier: null, loose: true, order: null, confirmations: loose });
  }
  for (const row of confirmations) {
    if (used.has(row.id)) continue;
    groups.push({ key: row.id, supplier: null, loose: false, order: null, confirmations: [row] });
  }
  return groups;
}
