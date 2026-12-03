import { SalesError } from "./errors";
import { PLANNING_CREW, isIsoDay, officeJobOpen } from "./planning";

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

/** Dubbel, tripel of andere. Beide blijft in de databank, maar hoort niet meer in het menu. */
export const GLASS_TYPES = ["DUBBEL", "TRIEPEL", "ANDERE"] as const;

export type GlassTypeId = (typeof GLASS_TYPES)[number];

export const GLASS_DELIVERIES = ["WERF", "THIELEMANS"] as const;
export type GlassDeliveryId = (typeof GLASS_DELIVERIES)[number];

export const TRUCKS = ["DAF", "VOLVO"] as const;
export type TruckId = (typeof TRUCKS)[number];

/** Vrachtwagen 1 is DAF, vrachtwagen 2 is VOLVO. */
export const TRUCK_LABELS: Record<TruckId, string> = {
  DAF: "DAF",
  VOLVO: "VOLVO",
};

export const FINISHES = [
  { id: "FOLIES", label: "Folies kleven" },
  { id: "KIT", label: "Afkitten" },
  { id: "ALARM", label: "Alarmcontacten" },
] as const;
export type FinishId = (typeof FINISHES)[number]["id"];

export const MOTOR_DRIVES = ["IO", "SWITCH"] as const;
export type MotorDriveId = (typeof MOTOR_DRIVES)[number];

export const SHADING_BRANDS = ["HAROL", "RENSON", "ROMA"] as const;
export type ShadingBrandId = (typeof SHADING_BRANDS)[number];

export const HANDLES = ["TOUCH", "HORIZON", "OTHER"] as const;
export type HandleId = (typeof HANDLES)[number];

export const PULLS = ["REYNAERS", "PUSH_PULL", "FENEKO"] as const;
export type PullId = (typeof PULLS)[number];

export const CYLINDERS = ["STANDARD", "SECURITY"] as const;
export type CylinderId = (typeof CYLINDERS)[number];

export const SLIDING_HANDLES = ["CUP", "INSIDE_OUTSIDE"] as const;
export type SlidingHandleId = (typeof SLIDING_HANDLES)[number];

/** Plaatsingsploeg op het project, in vaste volgorde. Los van de portretten op de planning. */
export const INSTALLATION_CREW = [
  { id: "micha", name: "MICHA" },
  { id: "yves-dn", name: "YVES DN" },
  { id: "glasploeg", name: "GLASPLOEG" },
  { id: "yves-vb", name: "YVES VB" },
  { id: "rafal", name: "RAFAL" },
  { id: "rafrol", name: "RAFROL" },
  { id: "davy", name: "DAVY" },
  { id: "ion-f", name: "ION F" },
  { id: "ion-g", name: "ION G" },
  { id: "ion-s", name: "ION S" },
  { id: "kristof-de-pauw", name: "KRISTOF DE PAUW" },
  { id: "niculai", name: "NICULAI" },
  { id: "vladi-c", name: "VLADI C" },
] as const;
export type InstallationCrewId = (typeof INSTALLATION_CREW)[number]["id"];

export const CHECK_IN_MAX = 200;
export const NOTE_MAX = 200;
export const PROJECT_NOTE_MAX = 4000;
export const TECH_MAX = 500;

const SERIES_IDS = new Set<string>(WINDOW_SERIES.map((row) => row.id));
const SERIES_ORDER = WINDOW_SERIES.map((row) => row.id);
const GLASS_IDS = new Set<string>(GLASS_TYPES);
const FINISH_IDS = new Set<string>(FINISHES.map((row) => row.id));
const FINISH_ORDER = FINISHES.map((row) => row.id);
const CREW_IDS = new Set<string>(INSTALLATION_CREW.map((row) => row.id));
const CREW_ORDER = INSTALLATION_CREW.map((row) => row.id);
const CREW_LABELS = new Map<string, string>(INSTALLATION_CREW.map((row) => [row.id, row.name]));
const STORED_CREW_LABELS = new Map<string, string>(PLANNING_CREW.map((row) => [row.id, row.name]));
const TRUCK_RESOURCE_IDS = new Set<string>(PLANNING_CREW.filter((row) => row.kind === "truck").map((row) => row.id));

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
  return parseNote(value, CHECK_IN_MAX, "checkInInvalid");
}

export function parseProjectNotes(value: unknown): string | null {
  return parseNote(value, PROJECT_NOTE_MAX);
}

export function parseNote(value: unknown, max = NOTE_MAX, code = "dossierNoteInvalid"): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new SalesError(code);
  const text = value.trim();
  if (!text) return null;
  if (text.length > max) throw new SalesError(code);
  return text;
}

export function parseChoice<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (value == null || value === "") return null;
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) return value as T;
  throw new SalesError("dossierChoiceInvalid");
}

export function parseFlag(value: unknown): boolean {
  if (value === true || value === false) return value;
  throw new SalesError("dossierChoiceInvalid");
}

export function parseFinishes(value: unknown): FinishId[] {
  if (!Array.isArray(value)) throw new SalesError("dossierChoiceInvalid");
  const picked = new Set<FinishId>();
  for (const item of value) {
    if (typeof item !== "string" || !FINISH_IDS.has(item)) throw new SalesError("dossierChoiceInvalid");
    picked.add(item as FinishId);
  }
  return FINISH_ORDER.filter((id) => picked.has(id));
}

export function knownFinishes(values: readonly string[] | null | undefined): FinishId[] {
  const picked = new Set<FinishId>();
  for (const item of values ?? []) {
    if (FINISH_IDS.has(item)) picked.add(item as FinishId);
  }
  return FINISH_ORDER.filter((id) => picked.has(id));
}

export function parseInstallationCrew(value: unknown): InstallationCrewId[] {
  if (!Array.isArray(value)) throw new SalesError("dossierChoiceInvalid");
  const picked = new Set<InstallationCrewId>();
  for (const item of value) {
    if (typeof item !== "string" || !CREW_IDS.has(item)) throw new SalesError("dossierChoiceInvalid");
    picked.add(item as InstallationCrewId);
  }
  return CREW_ORDER.filter((id) => picked.has(id));
}

/** Officiële ploeg in lijstvolgorde. Een opgeslagen naam buiten de lijst blijft. Vrachtwagens niet. */
export function knownInstallationCrew(values: readonly string[] | null | undefined): string[] {
  const picked = new Set<InstallationCrewId>();
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const item of values ?? []) {
    if (!item || seen.has(item)) continue;
    seen.add(item);
    if (CREW_IDS.has(item)) {
      picked.add(item as InstallationCrewId);
      continue;
    }
    if (TRUCK_RESOURCE_IDS.has(item)) continue;
    kept.push(item);
  }
  return [...CREW_ORDER.filter((id) => picked.has(id)), ...kept];
}

/** Naam uit de plaatsingsploeg, anders de al opgeslagen naam. */
export function installationCrewLabel(id: string): string {
  return CREW_LABELS.get(id) ?? STORED_CREW_LABELS.get(id) ?? id;
}

export function glassNoteFor(glass: GlassTypeId | null, note: string | null): string | null {
  return glass === "ANDERE" ? note : null;
}

export function handleNoteFor(handle: HandleId | null, note: string | null): string | null {
  return handle === "OTHER" ? note : null;
}

export function pullNoteFor(pull: PullId | null, note: string | null): string | null {
  return pull === "PUSH_PULL" || pull === "FENEKO" ? note : null;
}

export function cylinderKeyedFor(cylinder: CylinderId | null, keyed: boolean): boolean {
  return cylinder === "SECURITY" ? keyed : false;
}

/** De binnendienstkaart bestaat al zolang chassis en glas nog leeg zijn. Alleen dan volgt de opmeetdatum die kaart. */
export function measurementFollowsOffice(input: {
  projectleidingAction: boolean | null;
  projectNumber: string | null;
  chassisWorkDays: number | null;
  glassWorkDays: number | null;
}): boolean {
  return officeJobOpen(input);
}

export function installationCrewPlan(input: {
  days: readonly string[];
  wanted: readonly string[];
  existing: readonly { id: string; resource: string; day: string }[];
}): { deleteIds: string[]; create: { resource: string; day: string }[] } {
  const daySet = new Set(input.days);
  const wanted = new Set(input.wanted.filter((id) => CREW_IDS.has(id)));
  const deleteIds: string[] = [];
  const have = new Set<string>();
  for (const row of input.existing) {
    if (!CREW_IDS.has(row.resource)) continue;
    if (!wanted.has(row.resource) || !daySet.has(row.day)) {
      deleteIds.push(row.id);
      continue;
    }
    have.add(`${row.resource}|${row.day}`);
  }
  const create: { resource: string; day: string }[] = [];
  for (const day of input.days) {
    for (const resource of CREW_ORDER) {
      if (!wanted.has(resource) || have.has(`${resource}|${day}`)) continue;
      create.push({ resource, day });
    }
  }
  return { deleteIds, create };
}
