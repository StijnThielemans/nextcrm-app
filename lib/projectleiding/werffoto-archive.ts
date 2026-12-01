import { crc32, deflateRawSync } from "node:zlib";

import type { PhotoAnnotation } from "./werffoto-numbering";

/** Desktop save dialog default for a Projectleiding photo project. */
export const WERFFOTO_PROJECT_FILE = "Thielemans_RaamStudio_Projectleiding.tc-foto";
export const WERFFOTO_PROJECT_DESCRIPTION = "RaamStudio-fotoproject";
export const WERFFOTO_PDF_DESCRIPTION = "Genummerde werffoto's";

export function photoAssetName(index: number, fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : ".jpg";
  const safe = /^\.[a-z0-9]+$/.test(ext) ? ext : ".jpg";
  return `assets/photo_${String(index).padStart(4, "0")}${safe}`;
}

/** Same payload as ProjectLeaderWindow._write_project. Photo bytes stay inside the zip. */
export function photoProjectArchive(input: {
  floorCode: string;
  nextNumber: string;
  photos: { name: string; bytes: Buffer; annotations: PhotoAnnotation[] }[];
}): Buffer {
  const files = input.photos.map((photo, index) => ({
    name: photo.name,
    asset: photoAssetName(index + 1, photo.name),
    bytes: photo.bytes,
    annotations: photo.annotations,
  }));
  const payload = {
    format: "thielemans-raamstudio-photo-project",
    format_version: 1,
    application: "Thielemans & Co RaamStudio Projectleiding",
    floor_code: input.floorCode,
    next_number: input.nextNumber,
    photos: files.map((file) => ({
      name: file.name,
      asset: file.asset,
      annotations: file.annotations,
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
