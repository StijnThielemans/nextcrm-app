/**
 * The RaamStudio calculatie workspace that follows Projectgegevens.
 * Field names match MainWindow._project_payload. Prices are not part of this file.
 */

import { WERFFOTO_NUMBER_RE } from "@/lib/projectleiding/werffoto-numbering";
import { RAAMSTUDIO_FORMAT } from "./read-project";

export const RAAMSTUDIO_APP_VERSION = "0.18.1";
export const RAAMSTUDIO_DOCUMENT_DESCRIPTION = "RaamStudio-project";

export const DRAWING_KINDS = [
  "Verdieping / grondplan",
  "Gevel",
  "Snede",
  "Dakplan",
  "Detail",
  "Overig",
] as const;

/** WindowInfoWorkspace.OPTIONS_BY_CATEGORY from the desktop program. */
export const RAAMINFO_OPTIONS: Record<string, readonly string[]> = {
  Onderaansluiting: [
    "Rubber", "Onderdorpel", "Renodorpel",
    "Alu dorpel 100", "Alu dorpel 110", "Alu dorpel 120", "Alu dorpel 130", "Alu dorpel 140",
    "Alu dorpel 150", "Alu dorpel 160", "Alu dorpel 170", "Alu dorpel 180", "Alu dorpel 190",
    "Alu dorpel 200", "Alu dorpel 210", "Alu dorpel 220", "Alu dorpel 230", "Alu dorpel 240",
    "Alu dorpel 250", "Alu dorpel 260", "Alu dorpel 270", "Alu dorpel 280", "Alu dorpel 290",
    "Alu dorpel 300", "Alu dorpel 310", "Alu dorpel 320", "Alu dorpel 330", "Alu dorpel 340",
    "Alu dorpel 350",
  ],
  Deur: [
    "Veiligheidscilinder", "Aluminium trekker PP", "Auto. tochtflatsluiter", "Onzichtbare deurdranger",
    "Duitse dorper", "Elektrisch slotpad", "Enkel Kruk Binnen", "VOD paneel binnenkant",
    "Kruk binnen+buiten", "VOD paneel buitenkant", "Motorslot", "Paniekkruk EN179",
    "Reynaers trekker", "Vaste schelpkruk buiten", "Werfc ilinder",
  ],
  Extra: ["Ophoogprofiel", "Screen", "Rolluik", "Verhoogd bovenprofiel voorzien", "Rooster"],
  Schuifraam: ["Kruk+komgreep+Knopcilinder", "Kruk+komgreep ZONDER cilinder"],
  Hoek: ["Glas op glas hoek", "Vaste hoek voorzien"],
  "Eigen tekst": [],
};

/** WindowInfoWorkspace.OPTIONS_BY_CATEGORY["Onderaansluiting"], in the desktop order. */
export const ONDERAANSLUITINGEN = RAAMINFO_OPTIONS.Onderaansluiting;

/** WindowInfoWorkspace.CATEGORY_COLORS, in the same order as the desktop combo. */
export const RAAMINFO_COLORS: Record<string, { line: string; pale: string; text: string }> = {
  Onderaansluiting: { line: "#1769aa", pale: "#e2f0ff", text: "#104b7c" },
  Deur: { line: "#bc5a13", pale: "#fff0df", text: "#7b3608" },
  Extra: { line: "#23834b", pale: "#e5f7e9", text: "#155c32" },
  Schuifraam: { line: "#bc5a13", pale: "#fff0df", text: "#7b3608" },
  Hoek: { line: "#bc5a13", pale: "#fff0df", text: "#7b3608" },
  "Eigen tekst": { line: "#7047a3", pale: "#f0e9fb", text: "#482878" },
};

/** WindowInfoWorkspace.CATEGORY_COLORS["Onderaansluiting"]. */
export const SILL_COLORS = RAAMINFO_COLORS.Onderaansluiting;

export const WORKSPACE_STEPS = [
  { id: "plannen", label: "Plannen", hint: "Kies de PDF's die dit programma gebruikt. Een oudere versie blijft op het dossier." },
  { id: "tekeningen", label: "Tekeningen", hint: "Sleep een kader rond een gevel, snede of grondplan en geef het een naam." },
  { id: "grondplan", label: "Grondplan", hint: "Alleen de grondplannen. Links staan de nummers. Klik op een grondplan om het volgende nummer te zetten." },
  { id: "gevels", label: "Gevels", hint: "Alleen gevels en snedes. Kies links een nummer van het grondplan en klik op de tekening." },
  { id: "maten", label: "Maten", hint: "Breedte onder het raam, hoogte ernaast. ??? vul je zelf in." },
  { id: "raaminfo", label: "Raaminfo", hint: "Kies bovenaan een catalogus en zet een stuk op de gevel. Dezelfde mag vaker. Sleep het label." },
] as const;

export type WorkspaceStepId = (typeof WORKSPACE_STEPS)[number]["id"];

/** A rectangle on the rendered page, from the top-left, as a fraction of the page. */
export type NormRect = { x: number; y: number; w: number; h: number };

export type WorkspaceDrawing = { planName: string; kind: string; name: string; page?: number; rect?: NormRect };
export type WorkspaceOpening = {
  planName: string;
  floor: string;
  number: string;
  page?: number;
  x?: number;
  y?: number;
  rect?: NormRect;
  /** Set when the number comes from a site photo. Renovation has no plan. */
  photoName?: string;
};
export type WorkspaceFacade = { planName: string; number: string; page?: number; x?: number; y?: number };
export type WorkspaceSize = { number: string; orientation: "width" | "height"; valueMm: string };

/** Label under or beside a window. A saved manual value stays. An empty one is ???, never a guessed figure. */
export function measureLabel(saved: string | undefined): string {
  const value = (saved ?? "").trim();
  return value || "???";
}
/** Offset of a measure label from the window, as a fraction of the clip. Absent means the default place. */
export type WorkspaceMeasurePlace = { number: string; orientation: "width" | "height"; dx: number; dy: number };
export type WorkspaceRaaminfo = { number: string; category: string; text: string };
/** One piece placed on a facade. x and y are fractions of the PDF page, the same plane as a facade number. */
export type WorkspaceSill = {
  text: string;
  /** Absent on older files. Those pieces are onderaansluitingen. */
  category?: string;
  planName: string;
  page: number;
  drawingName: string;
  x: number;
  y: number;
};

/** Clockwise page rotation, the same steps as PyMuPDF page.rotation. 0 is omitted. */
export type QuarterTurn = 90 | 180 | 270;

/** One open PDF page. Page 0 is stored, because a later page can turn on its own. */
export type PageRotation = { planName: string; page: number; degrees: QuarterTurn };

export type WorkspaceDraft = {
  drawings: WorkspaceDrawing[];
  openings: WorkspaceOpening[];
  facades: WorkspaceFacade[];
  sizes: WorkspaceSize[];
  measurePlaces?: WorkspaceMeasurePlace[];
  sills?: WorkspaceSill[];
  /** WindowInfoWorkspace custom texts. Empty stays off the file. */
  customInfo?: string[];
  raaminfo: WorkspaceRaaminfo[];
  pageRotations: PageRotation[];
  /**
   * PDF names active in this RaamStudio session.
   * Absent until someone chooses. The files on the dossier stay either way.
   */
  chosenPlans?: string[];
};

export type DossierPrefill = {
  number: string | null;
  name: string | null;
  customer: string | null;
  siteAddress: string;
  contact: string;
  seller: string | null;
  projectGroup: string | null;
};

export const EMPTY_DRAFT: WorkspaceDraft = {
  drawings: [],
  openings: [],
  facades: [],
  sizes: [],
  measurePlaces: [],
  sills: [],
  raaminfo: [],
  pageRotations: [],
};

const LIMIT = 400;

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord);
}

function baseName(value: string): string {
  const parts = value.split(/[/\\]/);
  return parts[parts.length - 1] || value;
}

function roundUnit(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** A drag offset. Zero is the default place under or beside the window. */
function labelShift(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < -1 || value > 1) return null;
  return roundUnit(value);
}

/** A fraction of the rendered page. Values outside 0–1 are not a web mark. */
function unit(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) return null;
  return roundUnit(value);
}

/** Page 0 stays omitted so an older file without a page still round-trips. */
function pageNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0 || value > 500) return undefined;
  return value;
}

function normRect(value: unknown): NormRect | null {
  let rawX: unknown;
  let rawY: unknown;
  let rawW: unknown;
  let rawH: unknown;
  if (isRecord(value) && ("w" in value || "h" in value)) {
    rawX = value.x;
    rawY = value.y;
    rawW = value.w;
    rawH = value.h;
  } else if (Array.isArray(value) && value.length >= 4) {
    rawX = value[0];
    rawY = value[1];
    rawW = Number(value[2]) - Number(value[0]);
    rawH = Number(value[3]) - Number(value[1]);
  } else {
    return null;
  }
  const x = unit(rawX);
  const y = unit(rawY);
  const w = unit(rawW);
  const h = unit(rawH);
  if (x == null || y == null || w == null || h == null || w < 0.008 || h < 0.008) return null;
  const width = Math.min(w, roundUnit(1 - x));
  const height = Math.min(h, roundUnit(1 - y));
  if (width < 0.008 || height < 0.008) return null;
  return { x, y, w: width, h: height };
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, roundUnit(value)));
}

/** Page index including 0. Drawing marks still omit page 0. */
function pageIndex(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 500) return null;
  return value;
}

function quarterTurn(value: unknown): QuarterTurn | null {
  const turn = typeof value === "number" ? ((value % 360) + 360) % 360 : NaN;
  if (turn === 90 || turn === 180 || turn === 270) return turn;
  return null;
}

/**
 * A displayed point after a clockwise quarter turn.
 * 90°: (x, y) -> (1 - y, x). 270° is one step left, the same as the desktop ↶ button.
 */
export function rotateNormalizedPoint(x: number, y: number, degrees: number): { x: number; y: number } {
  const turn = ((degrees % 360) + 360) % 360;
  if (turn === 90) return { x: clampUnit(1 - y), y: clampUnit(x) };
  if (turn === 180) return { x: clampUnit(1 - x), y: clampUnit(1 - y) };
  if (turn === 270) return { x: clampUnit(y), y: clampUnit(1 - x) };
  return { x: clampUnit(x), y: clampUnit(y) };
}

/** The rectangle around the same sheet region after the page turns clockwise. */
export function rotateNormalizedRect(rect: NormRect, degrees: number): NormRect {
  const corners = [
    rotateNormalizedPoint(rect.x, rect.y, degrees),
    rotateNormalizedPoint(rect.x + rect.w, rect.y, degrees),
    rotateNormalizedPoint(rect.x + rect.w, rect.y + rect.h, degrees),
    rotateNormalizedPoint(rect.x, rect.y + rect.h, degrees),
  ];
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    w: clampUnit(Math.max(...xs) - x),
    h: clampUnit(Math.max(...ys) - y),
  };
}

export function pageRotationOf(draft: WorkspaceDraft, planName: string, page: number): number {
  return draft.pageRotations.find((item) => item.planName === planName && item.page === page)?.degrees ?? 0;
}

/**
 * Turn one PDF page and move every mark on that page with it.
 * Other pages and other PDFs stay where they are. Prices are not touched.
 */
export function rotatePlanPage(draft: WorkspaceDraft, planName: string, page: number, delta: 90 | -90): WorkspaceDraft {
  const clockwise = delta === 90 ? 90 : 270;
  const onPage = (name: string, itemPage?: number) => name === planName && (itemPage ?? 0) === page;
  const drawings = draft.drawings.map((drawing) => {
    if (!onPage(drawing.planName, drawing.page) || !drawing.rect) return drawing;
    return { ...drawing, rect: rotateNormalizedRect(drawing.rect, clockwise) };
  });
  const openings = draft.openings.map((opening) => {
    if (!onPage(opening.planName, opening.page)) return opening;
    const point = opening.x != null && opening.y != null
      ? rotateNormalizedPoint(opening.x, opening.y, clockwise)
      : null;
    const rect = opening.rect ? rotateNormalizedRect(opening.rect, clockwise) : null;
    return {
      ...opening,
      ...(point ?? {}),
      ...(rect ? { rect } : {}),
    };
  });
  const facades = draft.facades.map((facade) => {
    if (!onPage(facade.planName, facade.page) || facade.x == null || facade.y == null) return facade;
    return { ...facade, ...rotateNormalizedPoint(facade.x, facade.y, clockwise) };
  });
  const sills = draft.sills?.map((sill) => {
    if (!onPage(sill.planName, sill.page)) return sill;
    return { ...sill, ...rotateNormalizedPoint(sill.x, sill.y, clockwise) };
  });
  const current = pageRotationOf(draft, planName, page);
  const next = quarterTurn((current + clockwise) % 360);
  const pageRotations = draft.pageRotations.filter((item) => !(item.planName === planName && item.page === page));
  if (next) pageRotations.push({ planName, page, degrees: next });
  return { ...draft, drawings, openings, facades, ...(sills ? { sills } : {}), pageRotations };
}

export function raamstudioDocumentName(number: string | null): string {
  const safe = clean(number ?? "", 80).replace(/[<>:"/\\|?*]/g, "_") || "dossier";
  return `RaamStudio ${safe}.tc-raam`;
}

/** RaamStudio of one offertedossier. The id sits in the path, not in a query string. */
export function raamstudioDossierHref(dossierId: string): string {
  return `/crm/dossiers/${dossierId}/raamstudio`;
}

/** The .tc-raam of this dossier. Prefer the file named for the dossier number. */
export function savedRaamstudioPlan<T extends { kind: string; name: string }>(
  plans: readonly T[],
  dossierNumber?: string | null,
): T | null {
  const files = plans.filter((plan) => plan.kind === "tc-raam");
  if (dossierNumber) {
    const named = files.find((plan) => plan.name.includes(dossierNumber));
    if (named) return named;
  }
  return files.find((plan) => plan.name.startsWith("RaamStudio ")) ?? files[0] ?? null;
}

export const RAAMSTUDIO_EXPORT_DESCRIPTION = "RaamStudio-onderaansluitingen";

/** Bestanden → Fotos. That folder is already on the dossier file list. */
export const RAAMSTUDIO_EXPORT_CATEGORY = "FOTOS" as const;

/** The PDF of this last step, stored on the dossier under Fotos. */
export function raamstudioExportName(number: string | null): string {
  const safe = clean(number ?? "", 80).replace(/[<>:"/\\|?*]/g, "_") || "dossier";
  return `RaamStudio ${safe} onderaansluitingen.pdf`;
}

/**
 * Change one placed raamnummer. Gevels, maten and raaminfo follow when no other
 * opening still uses the old code. Null means the code is empty or already used.
 * The same draft means nothing changed. No opening is added.
 */
export function renameOpeningNumber(draft: WorkspaceDraft, index: number, raw: string): WorkspaceDraft | null {
  const opening = draft.openings[index];
  if (!opening) return null;
  const number = clean(raw, 40);
  if (!number) return null;
  if (number === opening.number) return draft;
  if (draft.openings.some((item, itemIndex) => itemIndex !== index && item.number === number)) return null;
  const previous = opening.number;
  const openings = draft.openings.slice();
  openings[index] = { ...opening, number };
  const stillUsed = openings.some((item) => item.number === previous);
  const nextNumber = (value: string) => (!stillUsed && value === previous ? number : value);
  return {
    ...draft,
    openings,
    facades: draft.facades.map((item) => ({ ...item, number: nextNumber(item.number) })),
    sizes: draft.sizes.map((item) => ({ ...item, number: nextNumber(item.number) })),
    measurePlaces: draft.measurePlaces?.map((item) => ({ ...item, number: nextNumber(item.number) })),
    raaminfo: draft.raaminfo.map((item) => ({ ...item, number: nextNumber(item.number) })),
  };
}

/** MainWindow.next_number: the next raamnummer on a floor. */
export function nextWindowNumber(previous: string | null, floor: string): string {
  const level = clean(floor, 12) || "0";
  if (!previous) return `${level}.1`;
  const match = /^(.*?)(\d+)([a-zA-Z]?)$/.exec(previous.trim());
  if (!match) return `${level}.1`;
  const [, prefix, digits, suffix] = match;
  if (suffix) {
    return suffix.toLowerCase() < "z"
      ? `${prefix}${digits}${String.fromCharCode(suffix.toLowerCase().charCodeAt(0) + 1)}`
      : `${prefix}${Number(digits) + 1}`;
  }
  return `${prefix}${Number(digits) + 1}`;
}

/** Nieuwbouw starts by choosing the plan PDFs. Renovation has no plans and opens on the site photos. */
export function openingStep(
  _plans: { name: string; kind: string }[],
  projectGroup?: string | null,
): WorkspaceStepId {
  return projectGroup === "RENOVATIE" ? "grondplan" : "plannen";
}

/** A saved plan step has nothing to show on a renovation. The numbers live on the photos. */
export function stepForProject(step: WorkspaceStepId, projectGroup: string | null | undefined): WorkspaceStepId {
  if (projectGroup !== "RENOVATIE") return step;
  if (step === "plannen" || step === "tekeningen" || step === "gevels") return "grondplan";
  return step;
}

function floorFromNumber(number: string): string {
  const dot = number.lastIndexOf(".");
  return dot > 0 ? number.slice(0, dot) : "0";
}

/** Window numbers already placed on site photos. Nothing is added when a photo has no number. */
export function openingsFromSitePhotos(
  draft: WorkspaceDraft,
  photos: readonly { number: string; photoName: string }[],
): WorkspaceDraft {
  const fromPhotos: WorkspaceOpening[] = [];
  const seen = new Set<string>();
  for (const photo of photos) {
    const number = clean(photo.number, 40);
    const photoName = clean(photo.photoName, 180);
    if (!number || !photoName || seen.has(number) || !WERFFOTO_NUMBER_RE.test(number)) continue;
    seen.add(number);
    fromPhotos.push({ planName: "", floor: floorFromNumber(number), number, photoName });
  }
  if (!fromPhotos.length) {
    return { ...draft, openings: draft.openings.filter((opening) => opening.photoName && !opening.planName) };
  }
  return { ...draft, openings: fromPhotos };
}

/** Desktop workflow numbers. 1 is project data, which this screen skips. 2 is the chosen plan set. */
const DESKTOP_STEP: Record<WorkspaceStepId, number> = {
  plannen: 2,
  tekeningen: 3,
  grondplan: 4,
  gevels: 5,
  maten: 6,
  raaminfo: 7,
};

export function desktopStepIndex(step: WorkspaceStepId): number {
  return DESKTOP_STEP[step];
}

/** A saved desktop step, or null when the file has none this screen can open. */
export function stepFromActiveStep(value: unknown): WorkspaceStepId | null {
  const index = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isInteger(index)) return null;
  const found = (Object.entries(DESKTOP_STEP) as [WorkspaceStepId, number][]).find(([, desktop]) => desktop === index);
  return found?.[0] ?? null;
}

export function planForStep<T extends { name: string; kind: string }>(
  plans: T[],
  step: WorkspaceStepId,
): T | null {
  const pdfs = plans.filter((plan) => plan.kind === "plan");
  if (!pdfs.length) return null;
  if (step === "gevels") return pdfs.find((plan) => /gevel|snede|_G_N_|_S_N_/i.test(plan.name)) ?? pdfs[0];
  if (step === "grondplan") return pdfs.find((plan) => /grondplan|_P_N_/i.test(plan.name)) ?? pdfs[0];
  return pdfs[0];
}

/**
 * The PDFs this RaamStudio session uses.
 * Only a chosen name that is still a plan on the dossier. Nothing is invented, and nothing is removed from storage.
 */
export function plansForProgram<T extends { name: string; kind?: string }>(
  plans: readonly T[],
  chosenNames: readonly string[] | undefined,
): T[] {
  const pdfs = plans.filter((plan) => plan.kind == null || plan.kind === "plan");
  const chosen = chosenPlanList(chosenNames, pdfs.map((plan) => plan.name));
  if (!chosen?.length) return [];
  const allowed = new Set(chosen);
  return pdfs.filter((plan) => allowed.has(plan.name));
}

/** Drawing type from the file name, the same kinds as the desktop type list. */
export function suggestedDrawingKind(planName: string): (typeof DRAWING_KINDS)[number] {
  const name = planName.toLowerCase();
  if (/snede|doorsnede|section|_s_n_/.test(name)) return "Snede";
  if (/dakplan|dakvlak/.test(name)) return "Dakplan";
  if (/\bdetail\b|_d_n_/.test(name)) return "Detail";
  if (/grondplan|gelijkvloers|verdiep|kelder|zolder|_p_n_/.test(name)) return "Verdieping / grondplan";
  return "Gevel";
}

/** A name for a one-drawing sheet, from the file name. Empty when nothing is recognisable. */
export function suggestedDrawingName(planName: string): string {
  const base = baseName(planName).replace(/\.pdf$/i, "");
  if (/_vg_|voorgevel/.test(base.toLowerCase())) return "Voorgevel";
  if (/_ag_|achtergevel/.test(base.toLowerCase())) return "Achtergevel";
  if (/_lg_/.test(base.toLowerCase())) return "Zijgevel links";
  if (/_rg_/.test(base.toLowerCase())) return "Zijgevel rechts";
  const snede = /_S_N_([A-Za-z0-9]+)_/i.exec(base);
  if (snede) return `Snede ${snede[1].toUpperCase()}`;
  const level = /_P_N_([+-]?\d+)_/i.exec(base);
  if (level) {
    const code = level[1].replace("+", "");
    return code === "0" ? "Gelijkvloers" : `Niveau ${level[1]}`;
  }
  if (/grondplan/i.test(base)) return "Grondplan";
  if (/gevel/i.test(base)) return "Gevel";
  return "";
}

/** The name on a new clip. The typed name wins. A whole page still gets a name. */
export function drawingClipName(planName: string, kind: string, typed: string): string {
  const name = clean(typed, 120);
  if (name) return name;
  const suggested = suggestedDrawingName(planName);
  if (suggested) return suggested;
  if (kind === "Verdieping / grondplan") return "Grondplan";
  const fallback = clean(kind, 40);
  return fallback || "Tekening";
}

/** A marked gevel or snede. The name counts too: a grondplan named "voorgevel" stays on the facade steps. */
export function isFacadeDrawing(drawing: { kind: string; name: string }): boolean {
  if (drawing.kind === "Gevel" || drawing.kind === "Snede") return true;
  return /gevel|snede/i.test(drawing.name);
}

/** A marked grondplan or dakplan. A sheet that is also a gevel stays off this list. */
export function isFloorDrawing(drawing: { kind: string; name: string }): boolean {
  if (isFacadeDrawing(drawing)) return false;
  return drawing.kind === "Verdieping / grondplan" || drawing.kind === "Dakplan";
}

/**
 * What a plan file name says. Unknown stays unknown: "PLAN 01" is not a grondplan
 * and not a gevel, so it is not labelled as either.
 */
export function planFileRole(planName: string): "floor" | "facade" | "unknown" {
  const name = baseName(planName).toLowerCase();
  const floor = /grondplan|gelijkvloers|verdiep|kelder|zolder|dakplan|dakvlak|_p_n_/.test(name);
  const facade = /gevel|snede|doorsnede|section|_g_n_|_s_n_|_vg_|_ag_|_lg_|_rg_|voorgevel|achtergevel|zijgevel/.test(name);
  if (floor && !facade) return "floor";
  if (facade && !floor) return "facade";
  return "unknown";
}

export type ShownPlanSheet = {
  index: number;
  name: string;
  kind: string;
  planId: string;
  planName: string;
  page: number;
  rect: NormRect;
  /** The dossier file itself. There is no saved sheet selection behind this page. */
  fromFile: boolean;
};

const FULL_PAGE: NormRect = { x: 0, y: 0, w: 1, h: 1 };

function namedFileKind(planName: string, role: "floor" | "facade"): string {
  const kind = suggestedDrawingKind(planName);
  if (role === "floor") return kind === "Dakplan" ? "Dakplan" : "Verdieping / grondplan";
  return kind === "Snede" ? "Snede" : "Gevel";
}

/**
 * Sheets for Grondplan or the facade steps.
 * Saved knipsels win. With none, the plan PDFs of that step are shown whole.
 * A file whose name says neither stays available for both steps. Nothing is stored.
 */
export function sheetsForStep(
  drawings: readonly WorkspaceDrawing[],
  plans: readonly { id: string; name: string }[],
  role: "floor" | "facade",
): { sheets: ShownPlanSheet[]; fromFile: boolean } {
  const accept = role === "floor" ? isFloorDrawing : isFacadeDrawing;
  const selected: ShownPlanSheet[] = [];
  drawings.forEach((drawing, index) => {
    if (!drawing.rect || !accept(drawing)) return;
    const plan = plans.find((item) => item.name === drawing.planName);
    if (!plan) return;
    selected.push({
      index,
      name: drawing.name,
      kind: drawing.kind,
      planId: plan.id,
      planName: drawing.planName,
      page: drawing.page ?? 0,
      rect: drawing.rect,
      fromFile: false,
    });
  });
  if (selected.length) return { sheets: selected, fromFile: false };
  const explicit = plans.filter((plan) => planFileRole(plan.name) === role);
  const source = explicit.length ? explicit : plans.filter((plan) => planFileRole(plan.name) === "unknown");
  const sheets = source.map((plan, offset) => ({
    index: -(offset + 1),
    name: baseName(plan.name).replace(/\.pdf$/i, ""),
    kind: explicit.length ? namedFileKind(plan.name, role) : "Plan",
    planId: plan.id,
    planName: plan.name,
    page: 0,
    rect: FULL_PAGE,
    fromFile: true,
  }));
  return { sheets, fromFile: sheets.length > 0 };
}

/** Names from the saved choice that are still on the dossier. A name that is not there is dropped. */
function chosenPlanList(value: unknown, planNames: readonly string[]): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const wanted = new Set<string>();
  for (const item of value.slice(0, LIMIT)) {
    if (typeof item !== "string") continue;
    const match = canonicalPlan(item, planNames);
    if (match) wanted.add(match);
  }
  const chosen: string[] = [];
  for (const name of planNames) {
    if (!wanted.has(name) || chosen.includes(name)) continue;
    chosen.push(name);
  }
  return chosen;
}

function canonicalPlan(name: string, planNames: readonly string[]): string | null {
  const cleaned = clean(name, 180);
  if (!cleaned) return null;
  const folded = cleaned.toLowerCase();
  return planNames.find((plan) => plan === name)
    ?? planNames.find((plan) => plan === cleaned)
    ?? planNames.find((plan) => clean(plan, 180).toLowerCase() === folded)
    ?? null;
}

function millimetres(value: unknown): string | null {
  const text = clean(value, 12).replace(/\s/g, "");
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(text)) return null;
  return text;
}

export function normalizeDraft(draft: WorkspaceDraft, planNames: readonly string[]): WorkspaceDraft {
  const drawings: WorkspaceDrawing[] = [];
  for (const drawing of draft.drawings.slice(0, LIMIT)) {
    const planName = canonicalPlan(drawing.planName, planNames);
    const name = clean(drawing.name, 120);
    if (!planName || !name || !DRAWING_KINDS.includes(drawing.kind as (typeof DRAWING_KINDS)[number])) continue;
    const rect = normRect(drawing.rect);
    const page = pageNumber(drawing.page);
    drawings.push({ planName, kind: drawing.kind, name, ...(page ? { page } : {}), ...(rect ? { rect } : {}) });
  }
  const openings: WorkspaceOpening[] = [];
  for (const opening of draft.openings.slice(0, LIMIT)) {
    const number = clean(opening.number, 40);
    const photoName = clean(opening.photoName, 180);
    if (photoName && number && !clean(opening.planName, 180) && WERFFOTO_NUMBER_RE.test(number)) {
      openings.push({ planName: "", floor: clean(opening.floor, 12) || floorFromNumber(number), number, photoName });
      continue;
    }
    const planName = canonicalPlan(opening.planName, planNames);
    if (!planName || !number) continue;
    const x = unit(opening.x);
    const y = unit(opening.y);
    const rect = normRect(opening.rect);
    const page = pageNumber(opening.page);
    openings.push({
      planName,
      floor: clean(opening.floor, 12) || "0",
      number,
      ...(page ? { page } : {}),
      ...(x != null && y != null ? { x, y } : {}),
      ...(rect ? { rect } : {}),
    });
  }
  const facades: WorkspaceFacade[] = [];
  for (const facade of draft.facades.slice(0, LIMIT)) {
    const planName = canonicalPlan(facade.planName, planNames);
    const number = clean(facade.number, 40);
    if (!planName || !number) continue;
    const x = unit(facade.x);
    const y = unit(facade.y);
    const page = pageNumber(facade.page);
    facades.push({
      planName,
      number,
      ...(page ? { page } : {}),
      ...(x != null && y != null ? { x, y } : {}),
    });
  }
  const sizes: WorkspaceSize[] = [];
  for (const size of draft.sizes.slice(0, LIMIT)) {
    const number = clean(size.number, 40);
    const valueMm = millimetres(size.valueMm);
    if (!number || !valueMm || (size.orientation !== "width" && size.orientation !== "height")) continue;
    sizes.push({ number, orientation: size.orientation, valueMm });
  }
  const measurePlaces: WorkspaceMeasurePlace[] = [];
  const seenPlace = new Set<string>();
  for (const place of (draft.measurePlaces ?? []).slice(0, LIMIT)) {
    const number = clean(place.number, 40);
    const dx = labelShift(place.dx);
    const dy = labelShift(place.dy);
    if (!number || dx == null || dy == null || (place.orientation !== "width" && place.orientation !== "height")) continue;
    if (dx === 0 && dy === 0) continue;
    const key = `${number}\n${place.orientation}`;
    if (seenPlace.has(key)) continue;
    seenPlace.add(key);
    measurePlaces.push({ number, orientation: place.orientation, dx, dy });
  }
  const sills: WorkspaceSill[] = [];
  for (const sill of (draft.sills ?? []).slice(0, LIMIT)) {
    const planName = canonicalPlan(sill.planName, planNames);
    const drawingName = clean(sill.drawingName, 120);
    const text = clean(sill.text, 160);
    const category = catalogOf(sill.category, text);
    const x = unit(sill.x);
    const y = unit(sill.y);
    const page = pageIndex(sill.page);
    if (!planName || !drawingName || !text || !category || x == null || y == null || page == null) continue;
    sills.push({ text, category, planName, page, drawingName, x, y });
  }
  const customInfo: string[] = [];
  const seenCustom = new Set<string>();
  for (const value of (draft.customInfo ?? []).slice(0, LIMIT)) {
    const text = clean(value, 160);
    if (!text || seenCustom.has(text)) continue;
    seenCustom.add(text);
    customInfo.push(text);
  }
  const raaminfo: WorkspaceRaaminfo[] = [];
  for (const item of draft.raaminfo.slice(0, LIMIT)) {
    const number = clean(item.number, 40);
    const category = clean(item.category, 40);
    const text = clean(item.text, 160);
    if (!number || !text || !(category in RAAMINFO_OPTIONS)) continue;
    const allowed = RAAMINFO_OPTIONS[category];
    if (category !== "Eigen tekst" && !allowed.includes(text)) continue;
    raaminfo.push({ number, category, text });
  }
  const pageRotations: PageRotation[] = [];
  const seenRotation = new Set<string>();
  for (const item of (draft.pageRotations ?? []).slice(0, LIMIT)) {
    const planName = canonicalPlan(item.planName, planNames);
    const page = pageIndex(item.page);
    const degrees = quarterTurn(item.degrees);
    if (!planName || page == null || !degrees) continue;
    const key = `${planName}\n${page}`;
    if (seenRotation.has(key)) continue;
    seenRotation.add(key);
    pageRotations.push({ planName, page, degrees });
  }
  const chosenPlans = chosenPlanList(draft.chosenPlans, planNames);
  return {
    drawings,
    openings,
    facades,
    sizes,
    measurePlaces,
    sills,
    ...(customInfo.length ? { customInfo } : {}),
    raaminfo,
    pageRotations,
    ...(chosenPlans ? { chosenPlans } : {}),
  };
}

/** A piece belongs to one desktop catalog. A missing category stays an onderaansluiting. */
function catalogOf(category: unknown, text: string): string | null {
  if (!text) return null;
  const named = typeof category === "string" ? clean(category, 40) : "";
  const chosen = named && named in RAAMINFO_OPTIONS ? named : "Onderaansluiting";
  if (chosen === "Eigen tekst") return chosen;
  return RAAMINFO_OPTIONS[chosen].includes(text) ? chosen : null;
}

function projectType(group: string | null): "Nieuwbouw" | "Renovatie" | null {
  if (group === "NIEUWBOUW") return "Nieuwbouw";
  if (group === "RENOVATIE") return "Renovatie";
  return null;
}

/** Desktop documents[].page_rotations. Only plans with a turned page are written. */
function rotationDocuments(rotations: readonly PageRotation[], planNames: readonly string[]): Record<string, unknown>[] {
  return planNames.flatMap((name) => {
    const pages = rotations.filter((item) => item.planName === name);
    if (!pages.length) return [];
    const last = Math.max(...pages.map((item) => item.page));
    const pageRotations = Array.from({ length: last + 1 }, (_, index) => (
      pages.find((item) => item.page === index)?.degrees ?? 0
    ));
    return [{ name, original_path: name, page_rotations: pageRotations }];
  });
}

/**
 * project.json for a .tc-raam. Project fields come from the dossier.
 * The draft only adds drawings, numbers, sizes, raaminfo and page rotation.
 */
export function buildRaamstudioPayload(
  prefill: DossierPrefill,
  draft: WorkspaceDraft,
  planNames: readonly string[],
  step: WorkspaceStepId = "tekeningen",
): Record<string, unknown> {
  const work = normalizeDraft(draft, planNames);
  const details = {
    project_name: clean(prefill.name, 200),
    project_number: "",
    customer: clean(prefill.customer, 200),
    site_address: clean(prefill.siteAddress, 300),
    postal_city: "",
    contact: clean(prefill.contact, 200),
    project_leader: "",
    planned_date: "",
    seller: clean(prefill.seller, 200),
    notes: "",
    team: "",
  };
  const planNameSet = [...new Set(work.drawings.map((item) => item.planName).concat(
    work.openings.map((item) => item.planName),
    work.facades.map((item) => item.planName),
  ))].filter(Boolean);
  const payload: Record<string, unknown> = {
    format: RAAMSTUDIO_FORMAT,
    format_version: 1,
    application: "Thielemans & Co RaamStudio",
    app_version: RAAMSTUDIO_APP_VERSION,
    project_details: details,
    customer_choices: {},
    sources: planNameSet.map((name) => ({ name, original_path: name })),
    documents: rotationDocuments(work.pageRotations, planNames),
    selections: work.drawings.map((drawing) => ({
      source: drawing.planName,
      page_index: drawing.page ?? 0,
      ...(drawing.rect
        ? {
            rect: [
              drawing.rect.x,
              drawing.rect.y,
              roundUnit(drawing.rect.x + drawing.rect.w),
              roundUnit(drawing.rect.y + drawing.rect.h),
            ],
            rect_unit: "normalized",
          }
        : {}),
      kind: drawing.kind,
      name: drawing.name,
    })),
    tilo_drawings: work.drawings.map((drawing) => ({
      name: drawing.name,
      kind: drawing.kind,
      plan_name: drawing.planName,
      ...(drawing.page ? { page: drawing.page } : {}),
      ...(drawing.rect ? { rect: drawing.rect } : {}),
    })),
    window_markers: work.openings.filter((opening) => opening.planName).map((opening) => placedMarker({
      source: opening.planName,
      page_index: opening.page ?? 0,
      floor: opening.floor,
      number: opening.number,
      selection_index: -1,
    }, opening.x, opening.y, opening.rect)),
    facade_markers: work.facades.map((facade) => placedMarker({
      source: facade.planName,
      page_index: facade.page ?? 0,
      number: facade.number,
      selection_index: -1,
    }, facade.x, facade.y)),
    dimension_scales: {},
    dimensions: work.sizes.map((size) => ({
      number: size.number,
      orientation: size.orientation,
      value_mm: size.valueMm,
      selection_index: -1,
    })),
    ...(work.measurePlaces?.length ? {
      tilo_measure_places: work.measurePlaces.map((place) => ({
        number: place.number,
        orientation: place.orientation,
        dx: place.dx,
        dy: place.dy,
      })),
    } : {}),
    ...(work.sills?.length ? {
      tilo_sills: work.sills.map((sill) => ({
        text: sill.text,
        category: sill.category ?? "Onderaansluiting",
        plan_name: sill.planName,
        page: sill.page,
        drawing_name: sill.drawingName,
        x: sill.x,
        y: sill.y,
      })),
    } : {}),
    window_info_annotations: work.raaminfo.map((item) => ({
      number: item.number,
      category: item.category,
      text: item.text,
      selection_index: -1,
    })),
    window_info_sketches: [],
    custom_window_info_options: [...new Set([
      ...(work.customInfo ?? []),
      ...work.raaminfo.filter((item) => item.category === "Eigen tekst").map((item) => item.text),
      ...(work.sills ?? []).filter((sill) => sill.category === "Eigen tekst").map((sill) => sill.text),
    ])],
    active_floor: work.openings.at(-1)?.floor ?? "0",
    active_step: desktopStepIndex(step),
  };
  if (work.chosenPlans) payload.chosen_plans = work.chosenPlans;
  const type = projectType(prefill.projectGroup);
  if (type) payload.project_type = type;
  const photoOpenings = work.openings.filter((opening) => opening.photoName && !opening.planName);
  if (photoOpenings.length) {
    const byPhoto = new Map<string, string[]>();
    for (const opening of photoOpenings) {
      const name = opening.photoName ?? "";
      const numbers = byPhoto.get(name) ?? [];
      if (!numbers.includes(opening.number)) numbers.push(opening.number);
      byPhoto.set(name, numbers);
    }
    payload.renovation_windows = photoOpenings.map((opening) => ({
      number: opening.number,
      photo_name: opening.photoName,
      renovation: true,
    }));
    payload.renovation_photos = [...byPhoto].map(([name, numbers]) => ({
      name,
      annotations: numbers.map((number) => ({ number })),
    }));
  }
  return payload;
}

function markPlace(marker: Record<string, unknown>): { page?: number; x?: number; y?: number; rect?: NormRect } {
  if (marker.coord !== "normalized") return {};
  const x = unit(marker.x);
  const y = unit(marker.y);
  const rect = normRect(
    marker.x0 != null && marker.y0 != null && marker.x1 != null && marker.y1 != null
      ? [marker.x0, marker.y0, marker.x1, marker.y1]
      : null,
  );
  const page = pageNumber(marker.page_index);
  return {
    ...(page ? { page } : {}),
    ...(x != null && y != null ? { x, y } : {}),
    ...(rect ? { rect } : {}),
  };
}

function placedMarker(
  marker: Record<string, unknown>,
  x: number | undefined,
  y: number | undefined,
  rect?: NormRect,
): Record<string, unknown> {
  const placed = { ...marker };
  if (x != null && y != null) {
    placed.x = x;
    placed.y = y;
    placed.label_x = x;
    placed.label_y = y;
    placed.coord = "normalized";
  }
  if (rect) {
    placed.x0 = rect.x;
    placed.y0 = rect.y;
    placed.x1 = roundUnit(rect.x + rect.w);
    placed.y1 = roundUnit(rect.y + rect.h);
    placed.coord = "normalized";
  }
  return placed;
}

function planFromSource(source: unknown, planNames: readonly string[]): string | null {
  if (typeof source !== "string") return null;
  return canonicalPlan(baseName(source), planNames);
}

function sameRect(a: NormRect | undefined, b: NormRect | undefined): boolean {
  if (!a || !b) return !a && !b;
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/**
 * A mark made before the .tc-raam finished loading must not replace that file.
 * Saved clips, numbers and sizes stay. Local marks that are not in the file are added.
 */
export function mergeWorkspaceDraft(saved: WorkspaceDraft, local: WorkspaceDraft): WorkspaceDraft {
  const drawings = saved.drawings.slice();
  for (const drawing of local.drawings) {
    const duplicate = drawings.some((item) => (
      item.planName === drawing.planName
      && item.kind === drawing.kind
      && item.name === drawing.name
      && (item.page ?? 0) === (drawing.page ?? 0)
      && sameRect(item.rect, drawing.rect)
    ));
    if (!duplicate) drawings.push(drawing);
  }
  const openings = saved.openings.slice();
  for (const opening of local.openings) {
    const duplicate = openings.some((item) => (
      item.planName === opening.planName
      && item.number === opening.number
      && item.floor === opening.floor
      && (item.page ?? 0) === (opening.page ?? 0)
      && item.x === opening.x
      && item.y === opening.y
    ));
    if (!duplicate) openings.push(opening);
  }
  const facades = saved.facades.slice();
  for (const facade of local.facades) {
    const duplicate = facades.some((item) => (
      item.planName === facade.planName
      && item.number === facade.number
      && (item.page ?? 0) === (facade.page ?? 0)
      && item.x === facade.x
      && item.y === facade.y
    ));
    if (!duplicate) facades.push(facade);
  }
  const sizes = saved.sizes.slice();
  for (const size of local.sizes) {
    if (!sizes.some((item) => item.number === size.number && item.orientation === size.orientation)) sizes.push(size);
  }
  const measurePlaces = [...(saved.measurePlaces ?? [])];
  for (const place of local.measurePlaces ?? []) {
    if (!measurePlaces.some((item) => item.number === place.number && item.orientation === place.orientation)) {
      measurePlaces.push(place);
    }
  }
  const sills = [...(saved.sills ?? [])];
  for (const sill of local.sills ?? []) {
    const duplicate = sills.some((item) => (
      item.text === sill.text
      && item.planName === sill.planName
      && item.page === sill.page
      && item.drawingName === sill.drawingName
      && item.x === sill.x
      && item.y === sill.y
    ));
    if (!duplicate) sills.push(sill);
  }
  const raaminfo = saved.raaminfo.slice();
  for (const item of local.raaminfo) {
    if (!raaminfo.some((savedItem) => (
      savedItem.number === item.number && savedItem.category === item.category && savedItem.text === item.text
    ))) raaminfo.push(item);
  }
  const pageRotations = saved.pageRotations.slice();
  for (const rotation of local.pageRotations) {
    if (!pageRotations.some((item) => item.planName === rotation.planName && item.page === rotation.page)) {
      pageRotations.push(rotation);
    }
  }
  const customInfo = [...new Set([...(saved.customInfo ?? []), ...(local.customInfo ?? [])])];
  const chosenPlans = local.chosenPlans ?? saved.chosenPlans;
  return {
    drawings,
    openings,
    facades,
    sizes,
    measurePlaces,
    sills,
    ...(customInfo.length ? { customInfo } : {}),
    raaminfo,
    pageRotations,
    ...(chosenPlans ? { chosenPlans } : {}),
  };
}

/** Restore a workspace from project.json. Unknown plans stay out. */
export function workspaceFromPayload(payload: unknown, planNames: readonly string[]): WorkspaceDraft {
  if (!isRecord(payload) || payload.format !== RAAMSTUDIO_FORMAT) return EMPTY_DRAFT;
  const storedDrawings = records(payload.tilo_drawings);
  const drawingRecords = storedDrawings.length ? storedDrawings : records(payload.selections);
  const drawings: WorkspaceDrawing[] = [];
  for (const drawing of drawingRecords) {
    const planSource = drawing.plan_name ?? drawing.source;
    const planName = typeof planSource === "string" ? canonicalPlan(baseName(planSource), planNames) : null;
    const name = clean(drawing.name, 120);
    const kind = clean(drawing.kind, 40);
    if (!planName || !name || !DRAWING_KINDS.includes(kind as (typeof DRAWING_KINDS)[number])) continue;
    const normalized = drawing.rect_unit === "normalized" || drawing.coord === "normalized" || storedDrawings.length > 0;
    const rect = normalized ? normRect(drawing.rect) : null;
    const page = pageNumber(drawing.page ?? drawing.page_index);
    drawings.push({ planName, kind, name, ...(page ? { page } : {}), ...(rect ? { rect } : {}) });
  }
  const openings: WorkspaceOpening[] = records(payload.window_markers).flatMap((marker) => {
    const planName = planFromSource(marker.source, planNames);
    const number = clean(marker.number, 40);
    if (!planName || !number) return [];
    return [{ planName, floor: clean(marker.floor, 12) || "0", number, ...markPlace(marker) }];
  });
  for (const item of records(payload.renovation_windows)) {
    const number = clean(item.number, 40);
    const photoName = clean(item.photo_name, 180);
    if (!number || !photoName || openings.some((opening) => opening.number === number)) continue;
    openings.push({ planName: "", floor: floorFromNumber(number), number, photoName });
  }
  for (const photo of records(payload.renovation_photos)) {
    const photoName = clean(photo.name, 180);
    if (!photoName) continue;
    for (const annotation of records(photo.annotations)) {
      const number = clean(annotation.number, 40);
      if (!number || openings.some((opening) => opening.number === number)) continue;
      openings.push({ planName: "", floor: floorFromNumber(number), number, photoName });
    }
  }
  const facades: WorkspaceFacade[] = records(payload.facade_markers).flatMap((marker) => {
    const planName = planFromSource(marker.source, planNames);
    const number = clean(marker.number, 40);
    if (!planName || !number) return [];
    return [{ planName, number, ...markPlace(marker) }];
  });
  const sizes: WorkspaceSize[] = records(payload.dimensions).flatMap((dimension) => {
    const number = clean(dimension.number, 40);
    const valueMm = millimetres(dimension.value_mm);
    const orientation = dimension.orientation === "width" || dimension.orientation === "height"
      ? dimension.orientation
      : null;
    if (!number || !valueMm || !orientation) return [];
    return [{ number, orientation, valueMm }];
  });
  const measurePlaces: WorkspaceMeasurePlace[] = records(payload.tilo_measure_places).flatMap((place) => {
    const number = clean(place.number, 40);
    const orientation = place.orientation === "width" || place.orientation === "height" ? place.orientation : null;
    const dx = labelShift(place.dx);
    const dy = labelShift(place.dy);
    if (!number || !orientation || dx == null || dy == null) return [];
    return [{ number, orientation, dx, dy }];
  });
  const sills: WorkspaceSill[] = records(payload.tilo_sills).flatMap((item) => {
    const planName = planFromSource(item.plan_name, planNames);
    const drawingName = clean(item.drawing_name, 120);
    const text = clean(item.text, 160);
    const x = unit(item.x);
    const y = unit(item.y);
    const page = pageIndex(item.page) ?? 0;
    if (!planName || !drawingName || !text || x == null || y == null) return [];
    const category = catalogOf(item.category, text);
    if (!category) return [];
    return [{ text, category, planName, page, drawingName, x, y }];
  });
  const customInfo = (Array.isArray(payload.custom_window_info_options) ? payload.custom_window_info_options : []).flatMap((value) => {
    const text = typeof value === "string" ? clean(value, 160) : "";
    return text ? [text] : [];
  });
  const raaminfo: WorkspaceRaaminfo[] = records(payload.window_info_annotations).flatMap((item) => {
    const number = clean(item.number, 40);
    const category = clean(item.category, 40);
    const text = clean(item.text, 160);
    if (!number || !text || !(category in RAAMINFO_OPTIONS)) return [];
    return [{ number, category, text }];
  });
  const pageRotations: PageRotation[] = records(payload.documents).flatMap((document) => {
    const source = document.name ?? document.original_path;
    const planName = typeof source === "string" ? canonicalPlan(baseName(source), planNames) : null;
    if (!planName || !Array.isArray(document.page_rotations)) return [];
    return document.page_rotations.flatMap((value, page) => {
      const degrees = quarterTurn(value);
      if (!degrees) return [];
      return [{ planName, page, degrees }];
    });
  });
  const chosenPlans = chosenPlanList(payload.chosen_plans, planNames);
  return normalizeDraft({
    drawings,
    openings,
    facades,
    sizes,
    measurePlaces,
    sills,
    ...(customInfo.length ? { customInfo } : {}),
    raaminfo,
    pageRotations,
    ...(chosenPlans ? { chosenPlans } : {}),
  }, planNames);
}
