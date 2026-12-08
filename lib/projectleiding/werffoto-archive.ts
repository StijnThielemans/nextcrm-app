import { crc32, deflateRawSync } from "node:zlib";

import type { PhotoAnnotation } from "./werffoto-numbering";

/** Projectleiding photo project. Not the offerte file and not a RaamStudio .tc-raam. */
export const WERFFOTO_PROJECT_FILE = "Thielemans_RaamStudio_Projectleiding.tc-foto";
export const WERFFOTO_PROJECT_DESCRIPTION = "Werffoto's projectleiding";
/** Earlier saves used one shared description for both photo projects. */
export const WERFFOTO_PROJECT_LEGACY_DESCRIPTION = "RaamStudio-fotoproject";

/** Offerte photo project. A different file from projectleiding and from RaamStudio. */
export const WERFFOTO_OFFERTE_FILE = "Thielemans_RaamStudio_Offerte.tc-foto";
export const WERFFOTO_OFFERTE_DESCRIPTION = "Werffoto's offerte";

export const WERFFOTO_PDF_DESCRIPTION = "Genummerde werffoto's";
export const WERFFOTO_OFFERTE_PDF_DESCRIPTION = "Genummerde werffoto's offerte";
export const WERFFOTO_PROJECT_PDF_DESCRIPTION = "Genummerde werffoto's projectleiding";

/** The numbered-photo PDF already filed with this dossier, if someone saved one. */
export function numberedPdfDocument<T extends { description: string | null }>(
  documents: readonly T[],
  scope: "offerte" | "projectleiding",
): T | null {
  const wanted = scope === "offerte"
    ? [WERFFOTO_OFFERTE_PDF_DESCRIPTION]
    : [WERFFOTO_PROJECT_PDF_DESCRIPTION, WERFFOTO_PDF_DESCRIPTION];
  return documents.find((document) => document.description != null && wanted.includes(document.description)) ?? null;
}

export function werffotoArchiveTarget(scope: "offerte" | "projectleiding"): {
  fileName: string;
  description: string;
  category: "FOTOS_OFFERTE" | "FOTOS_PROJECTLEIDING";
  legacyDescriptions: string[];
} {
  if (scope === "offerte") {
    return {
      fileName: WERFFOTO_OFFERTE_FILE,
      description: WERFFOTO_OFFERTE_DESCRIPTION,
      category: "FOTOS_OFFERTE",
      legacyDescriptions: [],
    };
  }
  return {
    fileName: WERFFOTO_PROJECT_FILE,
    description: WERFFOTO_PROJECT_DESCRIPTION,
    category: "FOTOS_PROJECTLEIDING",
    legacyDescriptions: [WERFFOTO_PROJECT_LEGACY_DESCRIPTION],
  };
}

export function photoAssetName(index: number, fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : ".jpg";
  const safe = /^\.[a-z0-9]+$/.test(ext) ? ext : ".jpg";
  return `assets/photo_${String(index).padStart(4, "0")}${safe}`;
}

export type PhotoProjectLabel = { text: string; category?: string; x: number; y: number };

/** Same payload as ProjectLeaderWindow._write_project. Photo bytes stay inside the zip. */
export function photoProjectArchive(input: {
  floorCode: string;
  nextNumber: string;
  photos: { name: string; bytes: Buffer; annotations: PhotoAnnotation[]; infoLabels?: PhotoProjectLabel[] }[];
  measurements?: unknown[];
  application?: string;
}): Buffer {
  const files = input.photos.map((photo, index) => ({
    name: photo.name,
    asset: photoAssetName(index + 1, photo.name),
    bytes: photo.bytes,
    annotations: photo.annotations,
    infoLabels: photo.infoLabels ?? [],
  }));
  const payload = {
    format: "thielemans-raamstudio-photo-project",
    format_version: 1,
    application: input.application ?? "Thielemans & Co RaamStudio Projectleiding",
    floor_code: input.floorCode,
    next_number: input.nextNumber,
    ...(input.measurements && input.measurements.length ? { renovation_measurements: input.measurements } : {}),
    photos: files.map((file) => ({
      name: file.name,
      asset: file.asset,
      annotations: file.annotations,
      ...(file.infoLabels.length ? { info_labels: file.infoLabels } : {}),
    })),
  };
  return zipEntries([
    { name: "project.json", bytes: Buffer.from(JSON.stringify(payload), "utf8") },
    ...files.map((file) => ({ name: file.asset, bytes: file.bytes })),
  ]);
}

export function zipEntries(files: { name: string; bytes: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const raw = file.bytes;
    const data = deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(raw), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc32(raw), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, data);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, eocd]);
}
