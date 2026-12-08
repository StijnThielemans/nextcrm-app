/** Fixed material rows for the project, stored on placement_bundle.material_rows. */

export const MATERIAL_LABELS = [
  "Raam",
  "Deur",
  "Schuifdeur",
  "Glas",
  "Screen",
  "Rolluiken",
  "Plooiverk - Feneko",
  "Sandwichpaneel",
  "Trekkers",
  "Profielen Reynaers",
  "Vliezenramen / MSD / plissé",
  "Ankers volgens bijlagen",
  "Bouten moeren Berner",
  "Thermoblokken",
  "Slabben",
] as const;

export type MaterialLabel = (typeof MATERIAL_LABELS)[number];

export const MATERIAL_BRING_MAX = 500;
export const MATERIAL_QUANTITY_MAX = 40;
export const MATERIAL_STOCK_MAX = 200;
export const MATERIAL_PLACE_MAX = 200;

export type MaterialRow = {
  label: MaterialLabel;
  /** Wat mee te nemen. Empty until someone types it. The fixed label is not this text. */
  bring: string;
  quantity: string;
  loose: boolean;
  stock: string;
  /** Klaargezet. */
  ready: boolean;
  place: string;
};

const DESKTOP_ALIASES: Record<string, MaterialLabel> = {
  "plooiwerk - feneko": "Plooiverk - Feneko",
  "vliegenramen / msd / plissé": "Vliezenramen / MSD / plissé",
  "vliegenramen / msd / plisse": "Vliezenramen / MSD / plissé",
  "bouten, moeren, … berner": "Bouten moeren Berner",
  "bouten, moeren, ... berner": "Bouten moeren Berner",
  "bouten moeren berner": "Bouten moeren Berner",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n/g, " ").trim() : "";
}

function clamp(value: string, max: number): string {
  return value.slice(0, max);
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

const BY_KEY = new Map<string, MaterialLabel>();
for (const label of MATERIAL_LABELS) BY_KEY.set(normalize(label), label);
for (const [alias, label] of Object.entries(DESKTOP_ALIASES)) BY_KEY.set(normalize(alias), label);

export function emptyMaterialList(): MaterialRow[] {
  return MATERIAL_LABELS.map((label) => ({
    label,
    bring: "",
    quantity: "",
    loose: false,
    stock: "",
    ready: false,
    place: "",
  }));
}

/** A row counts only when someone entered a value. The fixed name alone does not. */
export function materialRowFilled(row: MaterialRow): boolean {
  return Boolean(row.bring || row.quantity || row.stock || row.place || row.loose || row.ready);
}

export function filledMaterialRows(rows: readonly MaterialRow[]): MaterialRow[] {
  return rows.filter(materialRowFilled);
}

function matchLabel(value: string, index: number): { label: MaterialLabel; bring: string } | null {
  const fallback = MATERIAL_LABELS[index] ?? null;
  if (!value) return fallback ? { label: fallback, bring: "" } : null;
  const known = BY_KEY.get(normalize(value));
  if (known) return { label: known, bring: "" };
  if (!fallback) return null;
  return { label: fallback, bring: value };
}

/** Fifteen fixed rows from the project column. Unknown fields, including a price, are ignored. */
export function materialRowsFromStored(value: unknown): MaterialRow[] {
  if (!Array.isArray(value)) return emptyMaterialList();
  return materialRowsFromPayload({ placement_bundle: { material_rows: value } });
}

/**
 * Keep a filled line from the .tc-raam.
 * A blank cell there can still show what was saved on the project.
 * Nothing is invented: an empty cell stays empty.
 */
export function mergeMaterialRows(
  fileRows: readonly MaterialRow[],
  storedRows: readonly MaterialRow[],
): MaterialRow[] {
  return MATERIAL_LABELS.map((label, index) => {
    const fromFile = fileRows[index]?.label === label ? fileRows[index] : null;
    const fromStore = storedRows[index]?.label === label ? storedRows[index] : null;
    const blank: MaterialRow = { label, bring: "", quantity: "", loose: false, stock: "", ready: false, place: "" };
    if (!fromFile || !materialRowFilled(fromFile)) {
      return fromStore && materialRowFilled(fromStore) ? { ...fromStore, label } : blank;
    }
    return {
      label,
      bring: fromFile.bring || fromStore?.bring || "",
      quantity: fromFile.quantity || fromStore?.quantity || "",
      loose: fromFile.loose,
      stock: fromFile.stock || fromStore?.stock || "",
      ready: fromFile.ready,
      place: fromFile.place || fromStore?.place || "",
    };
  });
}

/** Fifteen fixed rows. Saved text is kept. An unknown extra row is not added. */
export function materialRowsFromPayload(payload: unknown): MaterialRow[] {
  const rows = emptyMaterialList();
  if (!isRecord(payload)) return rows;
  const bundle = isRecord(payload.placement_bundle) ? payload.placement_bundle : null;
  const stored = bundle && Array.isArray(bundle.material_rows) ? bundle.material_rows : [];
  stored.forEach((item, index) => {
    if (!isRecord(item)) return;
    const matched = matchLabel(text(item.label) || text(item.material), index);
    if (!matched) return;
    const row = rows.find((candidate) => candidate.label === matched.label);
    if (!row) return;
    const place = text(item.place) || (typeof item.ready === "string" ? item.ready.trim() : "");
    row.bring = clamp(text(item.bring) || matched.bring, MATERIAL_BRING_MAX);
    row.quantity = clamp(text(item.quantity), MATERIAL_QUANTITY_MAX);
    row.loose = item.loose === true || item.loose_carry === true;
    row.stock = clamp(text(item.stock), MATERIAL_STOCK_MAX);
    row.ready = item.ready === true || item.ok === true;
    row.place = clamp(place, MATERIAL_PLACE_MAX);
  });
  return rows;
}

/** Replace the material rows. The fifteen labels must stay, in order. */
export function withMaterialRows(
  payload: Record<string, unknown>,
  rows: readonly MaterialRow[],
): Record<string, unknown> | null {
  if (rows.length !== MATERIAL_LABELS.length) return null;
  const next: MaterialRow[] = [];
  for (let index = 0; index < MATERIAL_LABELS.length; index += 1) {
    const row = rows[index];
    const label = MATERIAL_LABELS[index];
    if (!row || row.label !== label) return null;
    next.push({
      label,
      bring: clamp(text(row.bring), MATERIAL_BRING_MAX),
      quantity: clamp(text(row.quantity), MATERIAL_QUANTITY_MAX),
      loose: row.loose === true,
      stock: clamp(text(row.stock), MATERIAL_STOCK_MAX),
      ready: row.ready === true,
      place: clamp(text(row.place), MATERIAL_PLACE_MAX),
    });
  }
  const bundle = isRecord(payload.placement_bundle) ? { ...payload.placement_bundle } : {};
  bundle.material_rows = next;
  return { ...payload, placement_bundle: bundle };
}
