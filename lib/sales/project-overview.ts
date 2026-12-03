import { SalesError } from "./errors";
import { isIsoDay } from "./planning";

/** Profielreeksen op het projectoverzicht. Meerdere tegelijk. */
export const WINDOW_SERIES = [
  { id: "MASTERLINE", label: "Masterline" },
  { id: "SL38_CLASSIC_CLASSIC", label: "SL38 Classic Classic" },
  { id: "SL38_CUBIC_CLASSIC", label: "SL38 Cubic Classic" },
  { id: "SL38_FUNCTIONAL", label: "SL38 Functional" },
  { id: "CP130", label: "CP130" },
  { id: "CP155", label: "CP155" },
  { id: "MASTERPATIO", label: "Masterpatio" },
  { id: "HI_FINITY", label: "Hi-Finity" },
] as const;

export type WindowSeriesId = (typeof WINDOW_SERIES)[number]["id"];

export const GLASS_TYPES = ["DUBBEL", "TRIEPEL", "BEIDE", "ANDERE"] as const;

export type GlassTypeId = (typeof GLASS_TYPES)[number];

export const CHECK_IN_MAX = 200;

const SERIES_IDS = new Set<string>(WINDOW_SERIES.map((row) => row.id));
const SERIES_ORDER = WINDOW_SERIES.map((row) => row.id);
const GLASS_IDS = new Set<string>(GLASS_TYPES);

export function knownSeries(values: readonly string[] | null | undefined): WindowSeriesId[] {
  const picked = new Set<WindowSeriesId>();
  for (const item of values ?? []) {
    if (SERIES_IDS.has(item)) picked.add(item as WindowSeriesId);
  }
  return SERIES_ORDER.filter((id) => picked.has(id));
}

export function knownGlassType(value: string | null | undefined): GlassTypeId | null {
  return value && GLASS_IDS.has(value) ? (value as GlassTypeId) : null;
}

/** Lege lijst mag. Onbekende reeksen niet. Dubbels vallen weg, volgorde blijft die van de lijst. */
export function parseSeries(value: unknown): WindowSeriesId[] {
  if (!Array.isArray(value)) throw new SalesError("seriesInvalid");
  const picked = new Set<WindowSeriesId>();
  for (const item of value) {
    if (typeof item !== "string" || !SERIES_IDS.has(item)) throw new SalesError("seriesInvalid");
    picked.add(item as WindowSeriesId);
  }
  return SERIES_ORDER.filter((id) => picked.has(id));
}

export function parseGlassType(value: unknown): GlassTypeId | null {
  if (value == null || value === "") return null;
  if (typeof value === "string" && GLASS_IDS.has(value)) return value as GlassTypeId;
  throw new SalesError("glassTypeInvalid");
}

export function parseMeasurementDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !isIsoDay(value)) throw new SalesError("invalidDate");
  return value;
}

export function parseCheckIn(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new SalesError("checkInInvalid");
  const text = value.trim();
  if (!text) return null;
  if (text.length > CHECK_IN_MAX) throw new SalesError("checkInInvalid");
  return text;
}
