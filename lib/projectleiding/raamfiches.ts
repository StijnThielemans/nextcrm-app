/**
 * Raamfiches for one project.
 * Nieuwbouw reads the windows from the .tc-raam.
 * Renovatie reads the numbered site photos already stored on the dossier.
 * A photo is shown only when that file already carries the window number.
 */

import type { MaterialRow } from "./material-list";
import { postInstallRows } from "./post-install-checklist";
import { parseAnnotation, type PhotoAnnotation } from "./werffoto-numbering";

export const RAAMFICHE_NOTE_MAX = 4000;

export type PageBox = { width: number; height: number };

export type PlanFile = { id: string; name: string };

export type NumberedPhoto = {
  documentId: string;
  name: string;
  url: string;
  annotations: PhotoAnnotation[];
  /** Which photo folder this file belongs to. Unassigned stays out of a named column. */
  folder?: "offerte" | "projectleiding" | "unassigned";
};

export type NormRect = { x: number; y: number; w: number; h: number };

export type FicheMark = {
  number: string;
  x: number;
  y: number;
  active: boolean;
  rect?: NormRect;
};

export type FichePicture = {
  documentId: string;
  page: number;
  clip: NormRect;
  marks: FicheMark[];
};

/** One number from Werffoto's nummeren, in the original photo pixels. */
export type FichePhotoMark = {
  number: string;
  labelX: number;
  labelY: number;
  rect: [number, number, number, number] | null;
  points: [number, number][] | null;
  active: boolean;
};

export type FichePhoto = {
  documentId: string;
  url: string;
  name: string;
  marks: FichePhotoMark[];
};

export type RaamficheLayout = "nieuwbouw" | "renovatie";

export type RaamficheBoard = {
  status: "missing-file" | "unreadable" | "empty" | "ready";
  documentId: string | null;
  layout: RaamficheLayout;
  fiches: Raamfiche[];
  checklist: { number: string; ok: boolean; notes: string }[];
  materials: MaterialRow[];
};

export type Raamfiche = {
  id: string;
  number: string;
  place: string;
  note: string;
  situering: FichePicture | null;
  detail: FichePicture | null;
  facade: FichePicture | null;
  photo: FichePhoto | null;
  calculatiePhoto: FichePhoto | null;
  projectPhoto: FichePhoto | null;
  /** True when the checklist na plaatsing marks this window OK. */
  ok: boolean;
};

type Marker = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function records(value: unknown): Marker[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord);
}

function text(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function pageIndex(value: unknown): number {
  const page = num(value);
  if (page == null || !Number.isInteger(page) || page < 0 || page > 399) return 0;
  return page;
}

function baseName(value: string): string {
  const cut = value.split(/[/\\]/).pop() ?? value;
  return cut.trim();
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function clampClip(rect: NormRect): NormRect | null {
  const x = round4(Math.min(0.99, Math.max(0, rect.x)));
  const y = round4(Math.min(0.99, Math.max(0, rect.y)));
  const w = round4(Math.min(1 - x, Math.max(0, rect.w)));
  const h = round4(Math.min(1 - y, Math.max(0, rect.h)));
  if (w < 0.01 || h < 0.01 || x + w > 1.001 || y + h > 1.001) return null;
  return { x, y, w, h };
}

function fullPage(): NormRect {
  return { x: 0, y: 0, w: 1, h: 1 };
}

function kindText(record: Marker): string {
  return `${text(record.kind) ?? ""} ${text(record.name) ?? ""}`.toLowerCase();
}

function isFacadeKind(record: Marker): boolean {
  return /gevel|snede|doorsnede|elevation|section/.test(kindText(record));
}

function isFloorKind(record: Marker): boolean {
  return /grondplan|verdieping|dakplan|floor|gelijkvloers/.test(kindText(record)) && !isFacadeKind(record);
}

function markerNormalized(record: Marker): boolean {
  if (record.coord === "normalized") return true;
  const values = [record.x, record.y, record.x0, record.y0, record.x1, record.y1, record.label_x, record.label_y]
    .map(num)
    .filter((value): value is number => value != null);
  return values.length > 0 && values.every((value) => value >= 0 && value <= 1);
}

function rectNormalized(record: Marker): boolean {
  if (record.rect_unit === "normalized" || record.coord === "normalized") return true;
  const rect = record.rect;
  const values = Array.isArray(rect) ? rect.map(num).filter((value): value is number => value != null) : [];
  return values.length >= 4 && values.slice(0, 4).every((value) => value >= 0 && value <= 1);
}

function sourceName(record: Marker): string | null {
  return text(record.source) ?? text(record.original_path) ?? text(record.plan_name);
}

function matchPlan(name: string | null, plans: readonly PlanFile[]): PlanFile | null {
  if (!name) return null;
  const base = baseName(name).toLowerCase();
  return plans.find((plan) => baseName(plan.name).toLowerCase() === base) ?? null;
}

function boxKey(documentId: string, index: number): string {
  return `${documentId}:${index}`;
}

function fraction(value: number, normalized: boolean, span: number | null): number | null {
  if (!Number.isFinite(value)) return null;
  if (normalized || (value >= 0 && value <= 1)) return Math.min(1, Math.max(0, value));
  if (!span || span <= 0) return null;
  const next = value / span;
  if (next < -0.02 || next > 1.02) return null;
  return Math.min(1, Math.max(0, next));
}

function pointFrom(
  record: Marker,
  normalized: boolean,
  page: PageBox | null,
  preferLabel: boolean,
): { x: number; y: number } | null {
  const xRaw = preferLabel ? num(record.label_x) ?? num(record.x) : num(record.x) ?? num(record.label_x);
  const yRaw = preferLabel ? num(record.label_y) ?? num(record.y) : num(record.y) ?? num(record.label_y);
  const x0 = num(record.x0);
  const y0 = num(record.y0);
  const x1 = num(record.x1);
  const y1 = num(record.y1);
  const rawX = xRaw ?? (x0 != null && x1 != null ? (x0 + x1) / 2 : null);
  const rawY = yRaw ?? (y0 != null && y1 != null ? (y0 + y1) / 2 : null);
  if (rawX == null || rawY == null) return null;
  const x = fraction(rawX, normalized, page?.width ?? null);
  const y = fraction(rawY, normalized, page?.height ?? null);
  if (x == null || y == null) return null;
  return { x, y };
}

function openingBox(record: Marker, normalized: boolean, page: PageBox | null): NormRect | null {
  const x0 = num(record.x0);
  const y0 = num(record.y0);
  const x1 = num(record.x1);
  const y1 = num(record.y1);
  if (x0 == null || y0 == null || x1 == null || y1 == null) return null;
  const left = fraction(Math.min(x0, x1), normalized, page?.width ?? null);
  const right = fraction(Math.max(x0, x1), normalized, page?.width ?? null);
  const top = fraction(Math.min(y0, y1), normalized, page?.height ?? null);
  const bottom = fraction(Math.max(y0, y1), normalized, page?.height ?? null);
  if (left == null || right == null || top == null || bottom == null) return null;
  if (right - left < 0.001 || bottom - top < 0.001) return null;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

function selectionRect(record: Marker, page: PageBox | null): NormRect | null {
  const normalized = rectNormalized(record);
  const rect = record.rect;
  let x0: number | null = null;
  let y0: number | null = null;
  let x1: number | null = null;
  let y1: number | null = null;
  if (Array.isArray(rect) && rect.length >= 4) {
    x0 = num(rect[0]);
    y0 = num(rect[1]);
    x1 = num(rect[2]);
    y1 = num(rect[3]);
  } else if (isRecord(rect)) {
    const x = num(rect.x);
    const y = num(rect.y);
    const w = num(rect.w);
    const h = num(rect.h);
    if (x != null && y != null && w != null && h != null) {
      x0 = x;
      y0 = y;
      x1 = x + w;
      y1 = y + h;
    }
  }
  if (x0 == null || y0 == null || x1 == null || y1 == null) return null;
  const left = fraction(Math.min(x0, x1), normalized, page?.width ?? null);
  const right = fraction(Math.max(x0, x1), normalized, page?.width ?? null);
  const top = fraction(Math.min(y0, y1), normalized, page?.height ?? null);
  const bottom = fraction(Math.max(y0, y1), normalized, page?.height ?? null);
  if (left == null || right == null || top == null || bottom == null) return null;
  return clampClip({ x: left, y: top, w: right - left, h: bottom - top });
}

function contains(rect: NormRect, point: { x: number; y: number }): boolean {
  return point.x >= rect.x - 0.001 && point.y >= rect.y - 0.001 && point.x <= rect.x + rect.w + 0.001 && point.y <= rect.y + rect.h + 0.001;
}

function localPoint(clip: NormRect, point: { x: number; y: number }): { x: number; y: number; inside: boolean } {
  const x = (point.x - clip.x) / clip.w;
  const y = (point.y - clip.y) / clip.h;
  return { x, y, inside: x >= -0.001 && y >= -0.001 && x <= 1.001 && y <= 1.001 };
}

function localRect(clip: NormRect, rect: NormRect): NormRect | undefined {
  const x0 = Math.max(clip.x, rect.x);
  const y0 = Math.max(clip.y, rect.y);
  const x1 = Math.min(clip.x + clip.w, rect.x + rect.w);
  const y1 = Math.min(clip.y + clip.h, rect.y + rect.h);
  if (x1 - x0 < 0.001 || y1 - y0 < 0.001) return undefined;
  return {
    x: round4((x0 - clip.x) / clip.w),
    y: round4((y0 - clip.y) / clip.h),
    w: round4((x1 - x0) / clip.w),
    h: round4((y1 - y0) / clip.h),
  };
}

function detailClip(
  limit: NormRect,
  center: { x: number; y: number },
  opening: NormRect | null,
  page: PageBox | null,
): NormRect | null {
  const minW = page ? 16 / page.width : 0.015;
  const minH = page ? 16 / page.height : 0.015;
  const openingW = Math.max(minW, opening?.w ?? minW);
  const openingH = Math.max(minH, opening?.h ?? minH);
  const floorW = page ? 150 / page.width : 0.12;
  const floorH = page ? 105 / page.height : 0.08;
  let cropW = Math.max(floorW, openingW * 3.4);
  let cropH = Math.max(floorH, openingH * 4);
  if (cropW / Math.max(cropH, 1e-6) < 1.48) cropW = cropH * 1.48;
  else cropH = cropW / 1.48;
  cropW = Math.min(cropW, limit.w);
  cropH = Math.min(cropH, limit.h);
  if (!(cropW > 0) || !(cropH > 0)) return null;
  let left = center.x - cropW / 2;
  let top = center.y - cropH / 2;
  left = Math.max(limit.x, Math.min(left, limit.x + limit.w - cropW));
  top = Math.max(limit.y, Math.min(top, limit.y + limit.h - cropH));
  return clampClip({ x: left, y: top, w: cropW, h: cropH });
}

type Placed = {
  record: Marker;
  sourceIndex: number;
  number: string;
  plan: PlanFile | null;
  page: number;
  normalized: boolean;
  point: { x: number; y: number } | null;
  opening: NormRect | null;
  note: string;
};

function placeMarker(record: Marker, plans: readonly PlanFile[], boxes: ReadonlyMap<string, PageBox>, sourceIndex: number): Placed {
  const plan = matchPlan(sourceName(record), plans);
  const index = pageIndex(record.page_index);
  const normalized = markerNormalized(record);
  const page = plan ? boxes.get(boxKey(plan.id, index)) ?? null : null;
  return {
    record,
    sourceIndex,
    number: text(record.number) ?? "",
    plan,
    page: index,
    normalized,
    point: pointFrom(record, normalized, page, true),
    opening: openingBox(record, normalized, page),
    note: typeof record.projectleader_note === "string" ? record.projectleader_note : "",
  };
}

function sameSheet(marker: Placed, plan: PlanFile, page: number): boolean {
  return marker.plan?.id === plan.id && marker.page === page;
}

function selectionOn(selections: Marker[], planName: string, page: number, index: unknown): Marker | null {
  const at = num(index);
  if (at != null && Number.isInteger(at) && at >= 0 && at < selections.length) return selections[at] ?? null;
  const base = baseName(planName).toLowerCase();
  return selections.find((selection) => {
    const source = sourceName(selection);
    return !!source && baseName(source).toLowerCase() === base && pageIndex(selection.page_index) === page;
  }) ?? null;
}

function floorClip(marker: Placed, selections: Marker[], boxes: ReadonlyMap<string, PageBox>): NormRect {
  if (!marker.plan) return fullPage();
  const indexed = num(marker.record.selection_index);
  const chosen = indexed != null && Number.isInteger(indexed) && indexed >= 0 && indexed < selections.length
    ? selections[indexed]
    : null;
  const pool = selections.filter((selection) => {
    const source = sourceName(selection);
    return !!source
      && baseName(source).toLowerCase() === baseName(marker.plan?.name ?? "").toLowerCase()
      && pageIndex(selection.page_index) === marker.page
      && isFloorKind(selection);
  });
  const list = chosen && !isFacadeKind(chosen) ? [chosen, ...pool] : pool;
  const page = boxes.get(boxKey(marker.plan.id, marker.page)) ?? null;
  let best: NormRect | null = null;
  for (const selection of list) {
    const rect = selectionRect(selection, page);
    if (!rect) continue;
    if (marker.point && !contains(rect, marker.point) && selection !== chosen) continue;
    if (!best || rect.w * rect.h < best.w * best.h) best = rect;
  }
  return best ?? fullPage();
}

function marksOn(
  clip: NormRect,
  markers: Placed[],
  active: Placed,
  page: PageBox | null,
): FicheMark[] {
  const marks: FicheMark[] = [];
  for (const marker of markers) {
    if (!marker.number || !marker.point) continue;
    const local = localPoint(clip, marker.point);
    const isActive = marker.record === active.record;
    if (!local.inside && !isActive) continue;
    const opening = marker.opening ?? openingBox(marker.record, marker.normalized, page);
    const shown = opening ? localRect(clip, opening) : undefined;
    marks.push({
      number: marker.number,
      x: round4(Math.min(0.96, Math.max(0.04, local.x))),
      y: round4(Math.min(0.96, Math.max(0.04, local.y))),
      active: isActive,
      ...(shown ? { rect: shown } : {}),
    });
  }
  return marks;
}

function picture(
  plan: PlanFile | null,
  page: number,
  clip: NormRect | null,
  marks: FicheMark[],
): FichePicture | null {
  if (!plan || !clip) return null;
  return { documentId: plan.id, page: page + 1, clip, marks };
}

function photoMark(annotation: PhotoAnnotation, number: string): FichePhotoMark {
  return {
    number: annotation.number.trim(),
    labelX: annotation.label_x,
    labelY: annotation.label_y,
    rect: annotation.rect.length === 4 ? annotation.rect : null,
    points: annotation.points && annotation.points.length >= 3 ? annotation.points : null,
    active: annotation.number.trim() === number,
  };
}

/** The site photo that carries this window, with every number stored on that photo. */
function photoFor(number: string, photos: readonly NumberedPhoto[]): FichePhoto | null {
  for (const photo of photos) {
    const hit = photo.annotations.some((item) => item.number.trim() === number);
    if (!hit) continue;
    return {
      documentId: photo.documentId,
      url: photo.url,
      name: photo.name,
      marks: photo.annotations.flatMap((item) => {
        const mark = photoMark(item, number);
        return mark.number ? [mark] : [];
      }),
    };
  }
  return null;
}

function renovationRows(payload: Record<string, unknown>): Marker[] {
  const measurements = records(payload.renovation_measurements);
  const windows = records(payload.renovation_windows);
  const source = measurements.length ? measurements : windows;
  const photos = records(payload.renovation_photos);
  const seen = new Set<string>();
  const rows: Marker[] = [];
  for (const record of source) {
    const number = text(record.number);
    if (!number || seen.has(number)) continue;
    seen.add(number);
    const names = photos.flatMap((photo) => {
      const hit = records(photo.annotations).some((annotation) => text(annotation.number) === number);
      const name = text(photo.name);
      return hit && name ? [name] : [];
    });
    rows.push({
      number,
      source: names.length ? names.join(" · ") : "Renovatie",
      page_index: 0,
      projectleader_note: typeof record.projectleader_note === "string"
        ? record.projectleader_note
        : typeof record.note_projectleiding === "string"
          ? record.note_projectleiding
          : "",
      renovation_synthetic: true,
    });
  }
  return rows;
}

function placeLabel(marker: Placed, selections: Marker[]): string {
  if (marker.record.renovation_synthetic) {
    const source = text(marker.record.source);
    return source && source !== "renovatie-foto" ? source : "Renovatie";
  }
  const selection = marker.plan
    ? selectionOn(selections, marker.plan.name, marker.page, marker.record.selection_index)
    : null;
  const name = (selection && isFloorKind(selection) ? text(selection.name) : null)
    ?? (marker.plan ? baseName(marker.plan.name) : null)
    ?? (sourceName(marker.record) ? baseName(sourceName(marker.record) as string) : null)
    ?? "grondplan";
  return `${name} · p.${marker.page + 1}`;
}

function facadePicture(
  active: Placed,
  facades: Placed[],
  selections: Marker[],
  boxes: ReadonlyMap<string, PageBox>,
): FichePicture | null {
  const floor = text(active.record.floor);
  const matches = facades.filter((marker) => marker.number === active.number);
  const sameFloor = floor ? matches.filter((marker) => text(marker.record.floor) === floor) : [];
  const pool = sameFloor.length ? sameFloor : matches;
  if (!pool.length) return null;
  const preferred = num(active.record.report_facade_marker_index);
  const chosen = (preferred != null
    ? pool.find((marker) => marker.sourceIndex === preferred)
    : null) ?? pool[0];
  if (!chosen?.plan) return null;
  const page = boxes.get(boxKey(chosen.plan.id, chosen.page)) ?? null;
  const indexed = num(chosen.record.selection_index);
  const selected = indexed != null && Number.isInteger(indexed) && indexed >= 0 && indexed < selections.length
    ? selections[indexed]
    : null;
  const poolSelections = selections.filter((selection) => {
    const source = sourceName(selection);
    return !!source
      && baseName(source).toLowerCase() === baseName(chosen.plan?.name ?? "").toLowerCase()
      && pageIndex(selection.page_index) === chosen.page
      && isFacadeKind(selection);
  });
  const candidates = selected ? [selected, ...poolSelections] : poolSelections;
  let clip: NormRect | null = null;
  for (const selection of candidates) {
    const rect = selectionRect(selection, page);
    if (!rect) continue;
    if (chosen.point && !contains(rect, chosen.point) && selection !== selected) continue;
    if (!clip || rect.w * rect.h < clip.w * clip.h) clip = rect;
  }
  const center = chosen.point ?? (chosen.opening
    ? { x: chosen.opening.x + chosen.opening.w / 2, y: chosen.opening.y + chosen.opening.h / 2 }
    : null);
  if (!clip && center) clip = detailClip(fullPage(), center, chosen.opening, page);
  if (!clip) return null;
  const onSheet = facades.filter((marker) => sameSheet(marker, chosen.plan as PlanFile, chosen.page));
  return picture(chosen.plan, chosen.page, clip, marksOn(clip, onSheet.length ? onSheet : [chosen], chosen, page));
}

export function raamficheLayout(payload: Record<string, unknown>): RaamficheLayout {
  const details = isRecord(payload.project_details) ? payload.project_details : {};
  const type = (text(payload.project_type) ?? text(details.project_type) ?? "").toLowerCase();
  if (type === "renovatie") return "renovatie";
  if (records(payload.renovation_measurements).length || records(payload.renovation_windows).length) return "renovatie";
  return "nieuwbouw";
}

function sameFileName(left: string, right: string): boolean {
  return baseName(left).toLowerCase() === baseName(right).toLowerCase();
}

function annotationsOn(record: Marker): PhotoAnnotation[] {
  return records(record.annotations).flatMap((item) => {
    const parsed = parseAnnotation(item);
    return parsed ? [parsed] : [];
  });
}

/** A photo named in the .tc-raam, only when that image is really on the dossier. */
function photoNamedIn(
  number: string,
  rows: readonly Marker[],
  photos: readonly NumberedPhoto[],
  skipNames: ReadonlySet<string>,
): FichePhoto | null {
  for (const row of rows) {
    const name = text(row.name);
    if (!name || skipNames.has(baseName(name).toLowerCase())) continue;
    const fileMarks = annotationsOn(row);
    const named = fileMarks.some((item) => item.number.trim() === number);
    const doc = photos.find((photo) => sameFileName(photo.name, name));
    if (!doc) continue;
    const stored = doc.annotations.some((item) => item.number.trim() === number);
    if (!named && !stored) continue;
    return photoFor(number, [stored ? doc : { ...doc, annotations: fileMarks }]);
  }
  return null;
}

/** One fiche per window stored in the calculatie project. Nothing is added. */
export function raamfichesFromPayload(
  payload: Record<string, unknown>,
  plans: readonly PlanFile[],
  photos: readonly NumberedPhoto[],
  boxes: ReadonlyMap<string, PageBox> = new Map(),
): Raamfiche[] {
  const selections = records(payload.selections);
  const stored = records(payload.window_markers);
  const rows = stored.length ? stored : renovationRows(payload);
  const windows = rows.map((record, index) => placeMarker(record, plans, boxes, index)).filter((marker) => marker.number);
  const facades = records(payload.facade_markers).map((record, index) => placeMarker(record, plans, boxes, index)).filter((marker) => marker.number);
  const layout = raamficheLayout(payload);
  const okNumbers = new Set(postInstallRows(payload).filter((row) => row.ok).map((row) => row.number));
  const calculatieNames = new Set(records(payload.renovation_photos).flatMap((photo) => {
    const name = text(photo.name);
    return name ? [baseName(name).toLowerCase()] : [];
  }));
  return windows.map((marker, index) => {
    const limit = marker.plan ? floorClip(marker, selections, boxes) : null;
    const onPlan = marker.plan ? windows.filter((item) => sameSheet(item, marker.plan as PlanFile, marker.page)) : [];
    const page = marker.plan ? boxes.get(boxKey(marker.plan.id, marker.page)) ?? null : null;
    const center = marker.point ?? (marker.opening
      ? { x: marker.opening.x + marker.opening.w / 2, y: marker.opening.y + marker.opening.h / 2 }
      : null);
    const detail = limit && center ? detailClip(limit, center, marker.opening, page) : null;
    const calculatiePhoto = layout === "renovatie"
      ? photoNamedIn(marker.number, records(payload.renovation_photos), photos, new Set())
        ?? photoFor(marker.number, photos.filter((photo) => photo.folder === "offerte"))
      : null;
    const projectPhoto = layout === "renovatie"
      ? photoNamedIn(marker.number, records(payload.project_leader_photos), photos, new Set())
        ?? photoNamedIn(marker.number, records(payload.report_photos), photos, calculatieNames)
        ?? photoFor(marker.number, photos.filter((photo) => photo.folder === "projectleiding"))
      : null;
    return {
      id: String(index),
      number: marker.number,
      place: placeLabel(marker, selections),
      note: marker.note,
      situering: layout === "renovatie" ? null : picture(marker.plan, marker.page, limit, limit ? marksOn(limit, onPlan, marker, page) : []),
      detail: layout === "renovatie" ? null : picture(marker.plan, marker.page, detail, detail ? marksOn(detail, onPlan, marker, page) : []),
      facade: layout === "renovatie" ? null : facadePicture(marker, facades, selections, boxes),
      photo: layout === "renovatie" ? null : photoFor(marker.number, photos),
      calculatiePhoto,
      projectPhoto,
      ok: okNumbers.has(marker.number),
    };
  });
}

function needsBox(record: Marker, plans: readonly PlanFile[]): { documentId: string; page: number } | null {
  const plan = matchPlan(sourceName(record), plans);
  if (!plan) return null;
  const page = pageIndex(record.page_index);
  if (!markerNormalized(record) && [record.x, record.y, record.x0, record.y0, record.x1, record.y1].some((value) => {
    const parsed = num(value);
    return parsed != null && (parsed < 0 || parsed > 1);
  })) {
    return { documentId: plan.id, page: page + 1 };
  }
  return null;
}

/** Plan pages whose stored coordinates are PDF points, so a crop needs the page size. */
export function planPagesToMeasure(
  payload: Record<string, unknown>,
  plans: readonly PlanFile[],
): { documentId: string; page: number }[] {
  const seen = new Set<string>();
  const pages: { documentId: string; page: number }[] = [];
  const add = (record: Marker) => {
    const hit = needsBox(record, plans);
    if (!hit) return;
    const key = `${hit.documentId}:${hit.page}`;
    if (seen.has(key)) return;
    seen.add(key);
    pages.push(hit);
  };
  for (const marker of records(payload.window_markers)) add(marker);
  for (const marker of records(payload.facade_markers)) add(marker);
  for (const selection of records(payload.selections)) {
    if (!selection.rect || rectNormalized(selection)) continue;
    const plan = matchPlan(sourceName(selection), plans);
    if (!plan) continue;
    const page = pageIndex(selection.page_index) + 1;
    const key = `${plan.id}:${page}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pages.push({ documentId: plan.id, page });
  }
  return pages;
}

/** Annotations stored on a photo project, keyed by the photo file name. An empty annotation list adds nothing. */
export function photoAnnotationsByName(payload: Record<string, unknown> | null): { name: string; annotations: PhotoAnnotation[] }[] {
  if (!payload) return [];
  const named: { name: string; annotations: PhotoAnnotation[] }[] = [];
  const seen = new Set<string>();
  for (const row of [...records(payload.photos), ...records(payload.renovation_photos)]) {
    const name = text(row.name);
    if (!name) continue;
    const key = baseName(name).toLowerCase();
    if (seen.has(key)) continue;
    const annotations = records(row.annotations).flatMap((item) => {
      const parsed = parseAnnotation(item);
      return parsed ? [parsed] : [];
    });
    if (!annotations.length) continue;
    seen.add(key);
    named.push({ name, annotations });
  }
  return named;
}

/**
 * Copy annotations from the photo project onto a dossier photo that has none yet.
 * A photo that already has numbers is left as it is. No photo is added.
 */
export function withFileAnnotations(
  photos: readonly NumberedPhoto[],
  named: readonly { name: string; annotations: PhotoAnnotation[] }[],
): NumberedPhoto[] {
  if (!named.length) return [...photos];
  return photos.map((photo) => {
    if (photo.annotations.length) return photo;
    const match = named.find((item) => baseName(item.name).toLowerCase() === baseName(photo.name).toLowerCase());
    if (!match?.annotations.length) return photo;
    return { ...photo, annotations: match.annotations };
  });
}

/** Project-leader remarks stored on renovation measurements. The measure note is not the remark. */
export function notesFromMeasurements(payload: Record<string, unknown> | null): Map<string, string> {
  const notes = new Map<string, string>();
  if (!payload) return notes;
  for (const row of records(payload.renovation_measurements)) {
    const number = text(row.number);
    if (!number || number.length > 40 || notes.has(number)) continue;
    const note = typeof row.projectleader_note === "string"
      ? row.projectleader_note
      : typeof row.note_projectleiding === "string"
        ? row.note_projectleiding
        : "";
    notes.set(number, note.replace(/\r\n/g, "\n").slice(0, RAAMFICHE_NOTE_MAX));
  }
  return notes;
}

/**
 * One fiche per number already on a renovation photo, then a stored measurement that has no photo yet.
 * Foto calculatie is the offerte photo. Foto projectleiding is the project-leader photo.
 * Nieuwbouw plan crops stay empty. A photo that does not carry the number is not used.
 */
export function renovationFichesFromPhotos(
  photos: readonly NumberedPhoto[],
  notes: ReadonlyMap<string, string>,
  okNumbers: ReadonlySet<string> = new Set(),
): Raamfiche[] {
  const calculatie = photos.filter((photo) => photo.folder === "offerte" || photo.folder === "unassigned");
  const project = photos.filter((photo) => photo.folder === "projectleiding");
  const numbers: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const number = raw.trim();
    if (!number || number.length > 40 || seen.has(number)) return;
    seen.add(number);
    numbers.push(number);
  };
  for (const photo of calculatie) {
    for (const mark of photo.annotations) add(mark.number);
  }
  for (const photo of project) {
    for (const mark of photo.annotations) add(mark.number);
  }
  notes.forEach((_note, number) => add(number));
  return numbers.map((number, index) => {
    const calculatiePhoto = photoFor(number, calculatie);
    const projectPhoto = photoFor(number, project);
    return {
      id: String(index),
      number,
      place: calculatiePhoto?.name ?? projectPhoto?.name ?? "Renovatie",
      note: notes.get(number) ?? "",
      situering: null,
      detail: null,
      facade: null,
      photo: null,
      calculatiePhoto,
      projectPhoto,
      ok: okNumbers.has(number),
    };
  });
}

/**
 * Write the project-leader remark onto the offerte photo project.
 * The photo list and its annotations stay as they were. An unknown number is refused.
 */
export function withPhotoProjectNote(
  payload: Record<string, unknown>,
  number: string,
  note: string,
  extraNumbers: readonly string[] = [],
): Record<string, unknown> | null {
  const target = number.trim();
  if (!target || target.length > 40) return null;
  const remark = note.replace(/\r\n/g, "\n").slice(0, RAAMFICHE_NOTE_MAX);
  const known = new Set(extraNumbers.map((item) => item.trim()).filter(Boolean));
  for (const row of records(payload.renovation_measurements)) {
    const value = text(row.number);
    if (value) known.add(value);
  }
  for (const photo of [...records(payload.photos), ...records(payload.renovation_photos)]) {
    for (const mark of records(photo.annotations)) {
      const value = text(mark.number);
      if (value) known.add(value);
    }
  }
  if (!known.has(target)) return null;
  const measurements = Array.isArray(payload.renovation_measurements) ? [...payload.renovation_measurements] : [];
  let found = false;
  const nextMeasurements = measurements.map((row) => {
    if (!isRecord(row) || text(row.number) !== target) return row;
    found = true;
    return { ...row, projectleader_note: remark };
  });
  if (!found) nextMeasurements.push({ number: target, projectleader_note: remark });
  return { ...payload, renovation_measurements: nextMeasurements };
}

/** Write the project leader's remark onto the stored window. Does not add a window. */
export function withProjectleaderNote(
  payload: Record<string, unknown>,
  number: string,
  note: string,
): Record<string, unknown> | null {
  const target = number.trim();
  if (!target || target.length > 40) return null;
  const remark = note.replace(/\r\n/g, "\n").slice(0, RAAMFICHE_NOTE_MAX);
  const markers = records(payload.window_markers);
  const keys = markers.length ? ["window_markers"] : ["renovation_measurements", "renovation_windows"];
  let found = false;
  const next: Record<string, unknown> = { ...payload };
  for (const key of keys) {
    const rows = records(payload[key]);
    if (!rows.length && !Array.isArray(payload[key])) continue;
    next[key] = (Array.isArray(payload[key]) ? payload[key] as unknown[] : []).map((row) => {
      if (!isRecord(row) || text(row.number) !== target) return row;
      found = true;
      return { ...row, projectleader_note: remark };
    });
  }
  return found ? next : null;
}

/** Window numbers shared by fiches, the checklist and the vordering lines. Order follows the fiches. */
export function ramenNummers(
  fiches: readonly { number: string }[],
  checklist: readonly { number: string }[],
  lijnen: readonly { nummer: string }[],
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  function add(raw: string) {
    const number = raw.trim();
    if (!number || seen.has(number)) return;
    seen.add(number);
    out.push(number);
  }
  for (const fiche of fiches) add(fiche.number);
  for (const row of checklist) add(row.number);
  for (const line of lijnen) add(line.nummer);
  return out;
}
