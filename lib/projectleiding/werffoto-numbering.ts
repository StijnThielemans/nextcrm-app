/**
 * Site-photo numbering from RaamStudio ProjectLeaderWindow and MainWindow.next_number.
 * Coordinates stay in the original photo pixels. This module does not store files.
 */

export const WERFFOTO_NUMBER_RE = /^[A-Za-z]?-?\d+\.\d+[a-zA-Z]?$/;

/** Extensions from the desktop file dialog "Selecteer werffoto's", plus iPhone HEIC. */
const PHOTO_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp", ".heic", ".heif"]);
const HEIC_EXTENSIONS = new Set([".heic", ".heif"]);

export const ZOOM_MIN = 0.08;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 1.2;

export const DEFAULT_FLOOR_CODE = "0";
export const DEFAULT_NEXT_NUMBER = "0.1";

export type PhotoPoint = [number, number];

export type PhotoAnnotation = {
  rect: [number, number, number, number];
  number: string;
  points?: PhotoPoint[];
  label_x: number;
  label_y: number;
  label_centered: boolean;
};

export type StoredPhoto = {
  documentId: string;
  annotations: PhotoAnnotation[];
};

/** Python 3 round: a half goes to the even integer. */
export function pythonRound(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const floor = Math.floor(abs);
  const frac = abs - floor;
  let rounded: number;
  if (frac > 0.5) rounded = floor + 1;
  else if (frac < 0.5) rounded = floor;
  else rounded = floor % 2 === 0 ? floor : floor + 1;
  return sign * rounded;
}

export const WERFFOTO_OFFERTE_CATEGORY = "FOTOS_OFFERTE";
export const WERFFOTO_PROJECT_CATEGORY = "FOTOS_PROJECTLEIDING";

/** Photos still filed as Fotos, or with no folder, until someone picks one of the two. */
const UNASSIGNED_PHOTO_CATEGORY = new Set(["", "FOTOS", "PHOTO"]);

export type WerffotoPhotoScope = "offerte" | "projectleiding";

/**
 * Offerte numbering shows Fotos offerte. Projectleiding numbering shows Fotos projectleiding.
 * A photo without one of those two folders stays on both screens.
 */
export function werffotoVisibleInScope(
  category: string | null | undefined,
  scope: WerffotoPhotoScope,
): boolean {
  const value = category?.trim() ?? "";
  if (UNASSIGNED_PHOTO_CATEGORY.has(value)) return true;
  return value === (scope === "offerte" ? WERFFOTO_OFFERTE_CATEGORY : WERFFOTO_PROJECT_CATEGORY);
}

/** Keep numbers on photos this screen does not show. */
export function mergeWerffotoPhotos(
  previous: readonly StoredPhoto[],
  saved: readonly StoredPhoto[],
): StoredPhoto[] {
  const replaced = new Set(saved.map((photo) => photo.documentId));
  return [
    ...previous.filter((photo) => !replaced.has(photo.documentId)),
    ...saved,
  ];
}

export function isWerffotoFileName(name: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return false;
  return PHOTO_EXTENSIONS.has(name.slice(dot).toLowerCase());
}

/** iPhone photos. The numbering page asks the file route for a JPEG of these. */
export function isHeicWerffotoName(name: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return false;
  return HEIC_EXTENSIONS.has(name.slice(dot).toLowerCase());
}

export function werffotoDisplayQuery(name: string): string {
  return isHeicWerffotoName(name) ? "?display=jpeg" : "";
}

/** MainWindow.next_number. The caller passes floor "0" when the floor field is empty. */
export function nextNumber(previous: string | null | undefined, floor: string): string {
  const prev = (previous ?? "").trim();
  if (!prev) return `${floor}.1`;
  const match = /^(.*?)(\d+)([a-zA-Z]?)$/.exec(prev);
  if (!match) return `${floor}.1`;
  const prefix = match[1] ?? "";
  const digits = match[2] ?? "";
  const suffix = match[3] ?? "";
  if (suffix) {
    if (suffix.toLowerCase() < "z") {
      return `${prefix}${digits}${String.fromCharCode(suffix.toLowerCase().charCodeAt(0) + 1)}`;
    }
    return `${prefix}${Number.parseInt(digits, 10) + 1}`;
  }
  return `${prefix}${Number.parseInt(digits, 10) + 1}`;
}

export function floorOrDefault(floor: string | null | undefined): string {
  return (floor ?? "").trim() || DEFAULT_FLOOR_CODE;
}

/** ProjectPhotoCanvas._annotation_center. */
export function annotationCenter(ann: { points?: PhotoPoint[]; rect?: number[] }): [number, number] {
  const pts = ann.points ?? [];
  if (pts.length >= 3) {
    let areaTwice = 0;
    let cxSum = 0;
    let cySum = 0;
    for (let idx = 0; idx < pts.length; idx += 1) {
      const [x1, y1] = pts[idx];
      const [x2, y2] = pts[(idx + 1) % pts.length];
      const cross = x1 * y2 - x2 * y1;
      areaTwice += cross;
      cxSum += (x1 + x2) * cross;
      cySum += (y1 + y2) * cross;
    }
    if (Math.abs(areaTwice) > 1e-8) {
      return [cxSum / (3 * areaTwice), cySum / (3 * areaTwice)];
    }
    return [
      pts.reduce((sum, point) => sum + point[0], 0) / pts.length,
      pts.reduce((sum, point) => sum + point[1], 0) / pts.length,
    ];
  }
  const rect = ann.rect ?? [0, 0, 0, 0];
  return [(Number(rect[0]) + Number(rect[2])) / 2, (Number(rect[1]) + Number(rect[3])) / 2];
}

/** Where a stored photo pixel sits on the rendered image. Null when the photo size is unknown. */
export function photoNumberPercent(
  x: number,
  y: number,
  width: number,
  height: number,
): { left: string; top: string } | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(width >= 1) || !(height >= 1)) return null;
  return { left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` };
}

export type PhotoBadgePreset = "editor" | "dossier";

/**
 * Screen size of a number badge, in CSS pixels.
 * The editor keeps the large badge. On a project-dossier photo the same number is a small mark, so the window stays visible.
 */
export function photoBadgeSize(number: string, preset: PhotoBadgePreset = "editor"): { width: number; height: number; fontSize: number } {
  const text = number.trim();
  if (preset === "dossier") {
    return {
      width: Math.max(14, Math.ceil(text.length * 3.2 + 6)),
      height: 10,
      fontSize: 7,
    };
  }
  return {
    width: Math.max(28, Math.ceil(text.length * 7.5 + 14)),
    height: 22,
    fontSize: text.length > 3 ? 10 : 12,
  };
}

export type PlacedPhotoBadge = {
  number: string;
  anchorX: number;
  anchorY: number;
  /** Badge center in photo pixels. The anchor when the badge did not have to move. */
  badgeX: number;
  badgeY: number;
  moved: boolean;
};

/**
 * Put each number on its saved photo pixel.
 * When two badges would cover each other, nudge only as far as needed and keep the anchor.
 */
export function placePhotoBadges(
  marks: readonly { number: string; x: number; y: number }[],
  imageWidth: number,
  imageHeight: number,
  displayWidth: number,
  displayHeight: number,
  preset: PhotoBadgePreset = "editor",
): PlacedPhotoBadge[] {
  const fallback = marks.map((mark) => ({
    number: mark.number,
    anchorX: mark.x,
    anchorY: mark.y,
    badgeX: mark.x,
    badgeY: mark.y,
    moved: false,
  }));
  if (imageWidth < 1 || imageHeight < 1 || displayWidth < 1 || displayHeight < 1) return fallback;
  const sx = displayWidth / imageWidth;
  const sy = displayHeight / imageHeight;
  const gap = 4;
  const items = marks.map((mark, index) => {
    const size = photoBadgeSize(mark.number, preset);
    return {
      number: mark.number,
      index,
      anchorX: mark.x,
      anchorY: mark.y,
      cx: mark.x * sx,
      cy: mark.y * sy,
      w: size.width,
      h: size.height,
    };
  });
  for (let pass = 0; pass < 24; pass += 1) {
    let shifted = false;
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i];
        const b = items[j];
        if (!a || !b) continue;
        const overlapX = (a.w + b.w) / 2 + gap - Math.abs(a.cx - b.cx);
        const overlapY = (a.h + b.h) / 2 + gap - Math.abs(a.cy - b.cy);
        if (overlapX <= 0 || overlapY <= 0) continue;
        const horizontal = overlapX <= overlapY;
        const sign = horizontal
          ? (b.cx > a.cx || (b.cx === a.cx && b.index > a.index) ? 1 : -1)
          : (b.cy > a.cy || (b.cy === a.cy && b.index > a.index) ? 1 : -1);
        const push = (horizontal ? overlapX : overlapY) / 2;
        if (horizontal) {
          a.cx -= push * sign;
          b.cx += push * sign;
        } else {
          a.cy -= push * sign;
          b.cy += push * sign;
        }
        shifted = true;
      }
    }
    for (const item of items) {
      const minX = item.w / 2;
      const maxX = Math.max(minX, displayWidth - item.w / 2);
      const minY = item.h / 2;
      const maxY = Math.max(minY, displayHeight - item.h / 2);
      const nextX = Math.min(maxX, Math.max(minX, item.cx));
      const nextY = Math.min(maxY, Math.max(minY, item.cy));
      if (nextX !== item.cx || nextY !== item.cy) {
        item.cx = nextX;
        item.cy = nextY;
        shifted = true;
      }
    }
    if (!shifted) break;
  }
  return items.map((item) => {
    const badgeX = item.cx / sx;
    const badgeY = item.cy / sy;
    const moved = Math.hypot(item.cx - item.anchorX * sx, item.cy - item.anchorY * sy) > 1;
    return {
      number: item.number,
      anchorX: item.anchorX,
      anchorY: item.anchorY,
      badgeX,
      badgeY,
      moved,
    };
  });
}

/** ProjectPhotoCanvas._label_radius. */
export function labelRadius(number: string): number {
  const size = pythonRound(10.5 + String(number).length * 0.65);
  return Math.max(11, Math.min(17, size));
}

export function clampZoom(factor: number): number {
  if (!Number.isFinite(factor)) return 1;
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, factor));
}

/** Ctrl and the wheel: a negative delta zooms in, the same step as the zoom buttons. */
export function wheelZoom(current: number, deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return clampZoom(current);
  return clampZoom(current * (deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP));
}

/** ProjectLeaderWindow.fit_photo, then set_zoom. */
export function fitZoom(viewportWidth: number, viewportHeight: number, imageWidth: number, imageHeight: number): number {
  const factor = Math.min(
    (viewportWidth - 20) / Math.max(1, imageWidth),
    (viewportHeight - 20) / Math.max(1, imageHeight),
  );
  return clampZoom(factor);
}

export function zoomPercent(factor: number): number {
  return pythonRound(clampZoom(factor) * 100);
}

export function displaySize(imageWidth: number, imageHeight: number, zoom: number): { width: number; height: number } {
  const factor = clampZoom(zoom);
  return {
    width: Math.max(1, pythonRound(imageWidth * factor)),
    height: Math.max(1, pythonRound(imageHeight * factor)),
  };
}

export function addOpening(input: {
  number: string;
  floor: string;
  width: number;
  height: number;
  points: PhotoPoint[];
}):
  | { ok: true; annotation: PhotoAnnotation; nextNumber: string }
  | { ok: false; reason: "invalid-number" | "too-few-points" } {
  const number = input.number.trim();
  if (!WERFFOTO_NUMBER_RE.test(number)) return { ok: false, reason: "invalid-number" };
  if (input.points.length < 3) return { ok: false, reason: "too-few-points" };
  const xs = input.points.map((point) => point[0]);
  const ys = input.points.map((point) => point[1]);
  const annotation: PhotoAnnotation = {
    rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    number,
    points: input.points.map((point) => [point[0], point[1]]),
    label_x: 0,
    label_y: 0,
    label_centered: true,
  };
  const [cx, cy] = annotationCenter(annotation);
  const maxX = input.width - 1;
  const maxY = input.height - 1;
  annotation.label_x = Math.max(0, Math.min(maxX, cx));
  annotation.label_y = Math.max(0, Math.min(maxY, cy));
  return { ok: true, annotation, nextNumber: nextNumber(number, floorOrDefault(input.floor)) };
}

export function applyNumber(number: string): { ok: true; number: string } | { ok: false } {
  const trimmed = number.trim();
  if (!WERFFOTO_NUMBER_RE.test(trimmed)) return { ok: false };
  return { ok: true, number: trimmed };
}

/** Canvas pixels to original photo pixels. A click and a corner drag both use this scale. */
export function photoPoint(canvasX: number, canvasY: number, sx: number, sy: number): PhotoPoint {
  return [canvasX / sx, canvasY / sy];
}

/**
 * Move one stored corner in original photo pixels.
 * The corner keeps its index, the number label stays, and the rect follows the new bounds.
 */
export function moveOpeningCorner(
  ann: PhotoAnnotation,
  corner: number,
  x: number,
  y: number,
  width: number,
  height: number,
): PhotoAnnotation {
  const points = ann.points;
  if (!points || points.length !== 4) return ann;
  if (!Number.isInteger(corner) || corner < 0 || corner > 3) return ann;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) return ann;
  const nextX = Math.min(Math.max(0, width), Math.max(0, x));
  const nextY = Math.min(Math.max(0, height), Math.max(0, y));
  const current = points[corner];
  if (!current || (current[0] === nextX && current[1] === nextY)) return ann;
  const nextPoints: PhotoPoint[] = points.map((point, index) => (
    index === corner ? [nextX, nextY] : [point[0], point[1]]
  ));
  const xs = nextPoints.map((point) => point[0]);
  const ys = nextPoints.map((point) => point[1]);
  const next: PhotoAnnotation = {
    ...ann,
    points: nextPoints,
    rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
  if (!ann.label_centered) return next;
  const [cx, cy] = annotationCenter(next);
  return {
    ...next,
    label_x: Math.max(0, Math.min(width, cx)),
    label_y: Math.max(0, Math.min(height, cy)),
  };
}

/** Dragged label. Clamp uses the photo width and height, and the label is no longer centered. */
export function moveLabel(
  ann: PhotoAnnotation,
  dx: number,
  dy: number,
  width: number,
  height: number,
): PhotoAnnotation {
  return {
    ...ann,
    label_centered: false,
    label_x: Math.max(0, Math.min(width, ann.label_x + dx)),
    label_y: Math.max(0, Math.min(height, ann.label_y + dy)),
  };
}

function textNumber(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item));
}

/** Same fallback as record.get("number", record.get("raamnummer", "")). */
function recordNumber(record: Record<string, unknown>): string {
  if ("number" in record) return textNumber(record.number);
  return textNumber(record.raamnummer);
}

/**
 * ProjectLeaderWindow.refresh_calculation_number_checklist.
 * Order: window_markers, windows, renovation_measurements, renovation_windows.
 */
export function calculationWindowNumbers(payload: unknown): string[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const data = payload as Record<string, unknown>;
  const expected: string[] = [];
  const add = (number: string) => {
    if (number && !expected.includes(number)) expected.push(number);
  };
  for (const marker of records(data.window_markers)) add(textNumber(marker.number));
  for (const record of records(data.windows)) add(recordNumber(record));
  for (const key of ["renovation_measurements", "renovation_windows"]) {
    for (const record of records(data[key])) add(recordNumber(record));
  }
  return expected;
}

export function checklistLines(expected: readonly string[], photos: readonly { annotations: readonly { number: string }[] }[]): string[] {
  if (expected.length === 0) return ["Geen raamnummers gevonden in Calculatie"];
  const marked = new Set<string>();
  for (const photo of photos) {
    for (const ann of photo.annotations) {
      const number = ann.number.trim();
      if (number) marked.add(number);
    }
  }
  return expected.map((number) => `${marked.has(number) ? "☑ " : "☐ "}${number}`);
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function parseAnnotation(value: unknown): PhotoAnnotation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const number = typeof record.number === "string" ? record.number.trim() : "";
  if (!WERFFOTO_NUMBER_RE.test(number)) return null;
  if (!Array.isArray(record.rect) || record.rect.length < 4) return null;
  const rectNums = [finite(record.rect[0]), finite(record.rect[1]), finite(record.rect[2]), finite(record.rect[3])];
  if (rectNums.some((item) => item == null)) return null;
  const rect = rectNums as [number, number, number, number];
  let points: PhotoPoint[] | undefined;
  if ("points" in record && record.points != null) {
    if (!Array.isArray(record.points) || record.points.length < 3) return null;
    const parsed: PhotoPoint[] = [];
    for (const point of record.points) {
      if (!Array.isArray(point) || point.length < 2) return null;
      const x = finite(point[0]);
      const y = finite(point[1]);
      if (x == null || y == null) return null;
      parsed.push([x, y]);
    }
    points = parsed;
  }
  const draft: PhotoAnnotation = {
    rect,
    number,
    ...(points ? { points } : {}),
    label_x: 0,
    label_y: 0,
    label_centered: true,
  };
  if (!("label_centered" in record)) {
    const [cx, cy] = annotationCenter(draft);
    draft.label_x = cx;
    draft.label_y = cy;
    return draft;
  }
  const labelX = finite(record.label_x);
  const labelY = finite(record.label_y);
  if (labelX == null || labelY == null || typeof record.label_centered !== "boolean") return null;
  draft.label_x = labelX;
  draft.label_y = labelY;
  draft.label_centered = record.label_centered;
  return draft;
}

export function parseStoredPhotos(value: unknown): StoredPhoto[] {
  if (!Array.isArray(value)) return [];
  const photos: StoredPhoto[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.documentId !== "string" || !record.documentId) continue;
    const annotations = Array.isArray(record.annotations)
      ? record.annotations.flatMap((ann) => {
          const parsed = parseAnnotation(ann);
          return parsed ? [parsed] : [];
        })
      : [];
    photos.push({ documentId: record.documentId, annotations });
  }
  return photos;
}

export type SitePhotoWindow = { number: string; photoName: string };

/** True when this dossier or project already has a number on a photo of that folder. */
export function scopeNumbered(
  storedPhotos: unknown,
  documents: readonly { id: string; name: string; category?: string | null }[],
  scope: WerffotoPhotoScope,
): boolean {
  const byId = new Map(documents.map((document) => [document.id, document]));
  for (const photo of parseStoredPhotos(storedPhotos)) {
    const document = byId.get(photo.documentId);
    if (!document || !isWerffotoFileName(document.name)) continue;
    if (!werffotoVisibleInScope(document.category, scope)) continue;
    if (photo.annotations.some((item) => item.number.trim())) return true;
  }
  return false;
}

/** Numbers already stored on the dossier photos. A photo without a number adds nothing. */
export function sitePhotoWindowNumbers(
  storedPhotos: unknown,
  documents: readonly { id: string; name: string }[],
): SitePhotoWindow[] {
  const names = new Map(documents.map((document) => [document.id, document.name]));
  const rows: SitePhotoWindow[] = [];
  const seen = new Set<string>();
  for (const photo of parseStoredPhotos(storedPhotos)) {
    const photoName = names.get(photo.documentId);
    if (!photoName || !isWerffotoFileName(photoName)) continue;
    for (const annotation of photo.annotations) {
      if (seen.has(annotation.number)) continue;
      seen.add(annotation.number);
      rows.push({ number: annotation.number, photoName });
    }
  }
  return rows;
}

export function photosFromDocuments<T extends { id: string; name: string }>(
  documents: readonly T[],
  stored: readonly StoredPhoto[],
): (T & { annotations: PhotoAnnotation[] })[] {
  const saved = new Map(stored.map((photo) => [photo.documentId, photo.annotations]));
  return documents.filter((doc) => isWerffotoFileName(doc.name)).map((doc) => ({
    ...doc,
    annotations: saved.get(doc.id) ?? [],
  }));
}

export type WerffotoSaveInput = {
  floorCode: string;
  nextNumber: string;
  photos: StoredPhoto[];
};

/** Keep annotations only for photo documents that are still in Bestanden. */
export function numberingToSave(input: unknown, allowedDocumentIds: readonly string[]): WerffotoSaveInput | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;
  if (typeof record.floorCode !== "string" || typeof record.nextNumber !== "string" || !Array.isArray(record.photos)) {
    return null;
  }
  const floorCode = record.floorCode.trim();
  const next = record.nextNumber.trim();
  if (floorCode.length > 80 || next.length > 80) return null;
  const allowed = new Set(allowedDocumentIds);
  const byId = new Map<string, PhotoAnnotation[]>();
  for (const photo of record.photos) {
    if (!photo || typeof photo !== "object" || Array.isArray(photo)) return null;
    const item = photo as Record<string, unknown>;
    if (typeof item.documentId !== "string" || byId.has(item.documentId) || !allowed.has(item.documentId)) return null;
    if (!Array.isArray(item.annotations)) return null;
    const annotations: PhotoAnnotation[] = [];
    for (const ann of item.annotations) {
      const parsed = parseAnnotation(ann);
      if (!parsed) return null;
      annotations.push(parsed);
    }
    byId.set(item.documentId, annotations);
  }
  return {
    floorCode,
    nextNumber: next,
    photos: allowedDocumentIds.map((documentId) => ({
      documentId,
      annotations: byId.get(documentId) ?? [],
    })),
  };
}

function actionPayload(input: unknown): string | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const payload = (input as { payload?: unknown }).payload;
  return typeof payload === "string" ? payload : null;
}

/**
 * Server actions are decoded as one array. A long string in that array, or
 * nested point arrays, hits the Flight size limit. The JSON sits on an object
 * property, which is not counted there.
 */
export function parseWerffotoNumberingPayload(input: unknown): unknown {
  const payload = actionPayload(input);
  if (payload == null) return null;
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return null;
  }
}

export function werffotoPdfPayload(input: unknown): string | null {
  return actionPayload(input);
}
