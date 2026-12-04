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
};

export type OrderFollowRow = {
  id: string;
  name: string;
  kind: "Bestelling" | "Orderbevestiging";
  status: "SENT" | "DELIVERED" | null;
  deliveryDate: string | null;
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

export function tagsWithDeliveryDate(tags: unknown, date: string): Record<string, unknown> {
  const base = tags && typeof tags === "object" && !Array.isArray(tags)
    ? { ...(tags as Record<string, unknown>) }
    : Array.isArray(tags)
      ? { items: tags }
      : {};
  return { ...base, orderDeliveryDate: date };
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

/** Bestellingen are Verstuurd. Orderbevestigingen stay open until Geleverd. */
export function orderFollowRows(documents: readonly OrderFollowFile[]): OrderFollowRow[] {
  const rows: OrderFollowRow[] = [];
  for (const document of documents) {
    if (document.category === "BESTELLINGEN") {
      rows.push({
        id: document.id,
        name: document.name,
        kind: "Bestelling",
        status: document.followStatus === ORDER_DELIVERED_STATUS ? ORDER_DELIVERED_STATUS : BESTELLING_FILE_STATUS,
        deliveryDate: null,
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
    });
  }
  return rows;
}
