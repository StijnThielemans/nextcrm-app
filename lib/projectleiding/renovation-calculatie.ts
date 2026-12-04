import type { PhotoAnnotation } from "./werffoto-numbering";

/** RenovationCalculationWindow type buttons, in the desktop order. */
export const RENOVATION_WINDOW_TYPES = [
  "Vast raam",
  "Draai-kiepraam",
  "Valraam",
  "Deur",
  "Schuifraam",
  "Stolpraam",
  "Anders",
] as const;

export type RenovationMeasureInput = {
  number: string;
  windowType: string;
  widthMm: string;
  heightMm: string;
  note: string;
  manual?: boolean;
};

export type RenovationLabelInput = {
  photoName: string;
  text: string;
  category: string | null;
  x: number;
  y: number;
};

export type RenovationPhotoRecord = {
  name: string;
  annotations: PhotoAnnotation[];
  info_labels: { text: string; category?: string; x: number; y: number }[];
  renovation_photo: true;
};

function cleanMeasure(value: string | undefined): string {
  return (value ?? "").trim();
}

function knownType(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  return (RENOVATION_WINDOW_TYPES as readonly string[]).includes(trimmed) ? trimmed : "";
}

/**
 * The calculatie-renovatie records stored in a .tc-raam.
 * Sizes stay empty until someone typed them. Photos are only the ones that already have a number.
 */
export function renovationRecords(input: {
  photos: readonly { name: string; annotations: readonly PhotoAnnotation[] }[];
  measures: readonly RenovationMeasureInput[];
  labels: readonly RenovationLabelInput[];
}): {
  project_type: "Renovatie";
  renovation_measurements: {
    number: string;
    window_type: string;
    width_mm: string;
    height_mm: string;
    note: string;
    complete: boolean;
    manual: boolean;
  }[];
  renovation_windows: { number: string; photo_name: string; renovation: true; annotation: PhotoAnnotation }[];
  renovation_photos: RenovationPhotoRecord[];
} {
  const photos: RenovationPhotoRecord[] = [];
  const windows: { number: string; photo_name: string; renovation: true; annotation: PhotoAnnotation }[] = [];
  const seen = new Set<string>();
  for (const photo of input.photos) {
    const name = photo.name.trim();
    if (!name || photo.annotations.length === 0) continue;
    const labels = input.labels.flatMap((label) => {
      const text = label.text.trim();
      if (label.photoName !== name || !text || !Number.isFinite(label.x) || !Number.isFinite(label.y)) return [];
      return [{
        text,
        ...(label.category?.trim() ? { category: label.category.trim() } : {}),
        x: label.x,
        y: label.y,
      }];
    });
    photos.push({
      name,
      annotations: photo.annotations.map((annotation) => ({ ...annotation })),
      info_labels: labels,
      renovation_photo: true,
    });
    for (const annotation of photo.annotations) {
      const number = annotation.number.trim();
      if (!number || seen.has(number)) continue;
      seen.add(number);
      windows.push({ number, photo_name: name, renovation: true, annotation: { ...annotation } });
    }
  }
  const measures = [...seen].map((number) => {
    const given = input.measures.find((item) => item.number.trim() === number);
    const windowType = knownType(given?.windowType);
    const width = cleanMeasure(given?.widthMm);
    const height = cleanMeasure(given?.heightMm);
    return {
      number,
      window_type: windowType,
      width_mm: width,
      height_mm: height,
      note: cleanMeasure(given?.note),
      complete: Boolean(windowType && width && height),
      manual: false,
    };
  });
  for (const extra of input.measures) {
    const number = extra.number.trim();
    if (!extra.manual || !number || seen.has(number)) continue;
    seen.add(number);
    const windowType = knownType(extra.windowType);
    const width = cleanMeasure(extra.widthMm);
    const height = cleanMeasure(extra.heightMm);
    measures.push({
      number,
      window_type: windowType,
      width_mm: width,
      height_mm: height,
      note: cleanMeasure(extra.note),
      complete: Boolean(windowType && width && height),
      manual: true,
    });
  }
  return {
    project_type: "Renovatie",
    renovation_measurements: measures,
    renovation_windows: windows,
    renovation_photos: photos,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Measures and labels already stored in a .tc-raam. Missing sizes stay empty. */
export function renovationDraft(payload: Record<string, unknown> | null): {
  measures: RenovationMeasureInput[];
  labels: RenovationLabelInput[];
} {
  if (!payload) return { measures: [], labels: [] };
  const measures = Array.isArray(payload.renovation_measurements)
    ? payload.renovation_measurements.flatMap((row) => {
        if (!isRecord(row) || !text(row.number)) return [];
        return [{
          number: text(row.number),
          windowType: text(row.window_type),
          widthMm: text(row.width_mm),
          heightMm: text(row.height_mm),
          note: text(row.note),
          manual: row.manual === true,
        }];
      })
    : [];
  const labels: RenovationLabelInput[] = [];
  if (Array.isArray(payload.renovation_photos)) {
    for (const photo of payload.renovation_photos) {
      if (!isRecord(photo) || !text(photo.name) || !Array.isArray(photo.info_labels)) continue;
      for (const label of photo.info_labels) {
        if (!isRecord(label) || !text(label.text) || typeof label.x !== "number" || typeof label.y !== "number") continue;
        labels.push({
          photoName: text(photo.name),
          text: text(label.text),
          category: text(label.category) || null,
          x: label.x,
          y: label.y,
        });
      }
    }
  }
  return { measures, labels };
}

export function applyRenovationCalculatie(
  payload: Record<string, unknown>,
  records: ReturnType<typeof renovationRecords>,
): Record<string, unknown> {
  return { ...payload, ...records };
}

/** Maten and raaminfo live on the offerte photo project, not in the RaamStudio .tc-raam. */
export function applyOffertePhotoRecords(
  payload: Record<string, unknown>,
  records: ReturnType<typeof renovationRecords>,
): Record<string, unknown> {
  const labels = new Map(records.renovation_photos.map((photo) => [photo.name, photo.info_labels]));
  const photos = Array.isArray(payload.photos)
    ? payload.photos.map((photo) => {
        if (!isRecord(photo) || typeof photo.name !== "string") return photo;
        return { ...photo, info_labels: labels.get(photo.name) ?? [] };
      })
    : payload.photos;
  return {
    ...payload,
    renovation_measurements: records.renovation_measurements,
    photos,
  };
}

/** Read maten and labels from the offerte .tc-foto. `photos` holds the labels. */
export function draftFromPhotoProject(payload: Record<string, unknown> | null) {
  if (!payload) return renovationDraft(null);
  const photos = Array.isArray(payload.photos) ? payload.photos : payload.renovation_photos;
  return renovationDraft({
    renovation_measurements: payload.renovation_measurements,
    renovation_photos: photos,
  });
}
