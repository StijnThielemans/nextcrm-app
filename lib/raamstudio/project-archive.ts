import { crc32, deflateRawSync } from "node:zlib";

import {
  buildRaamstudioPayload,
  type DossierPrefill,
  type WorkspaceDraft,
  type WorkspaceStepId,
} from "./workspace-model";

/** A .tc-raam zip with one stored entry: project.json. Method 8, same as a desktop save. */
export function zipProjectJson(payload: unknown): Buffer {
  const raw = Buffer.from(JSON.stringify(payload), "utf8");
  const data = deflateRawSync(raw);
  const name = Buffer.from("project.json");
  const method = 8;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(crc32(raw), 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(method, 10);
  central.writeUInt32LE(crc32(raw), 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(raw.length, 24);
  central.writeUInt16LE(name.length, 28);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + name.length, 12);
  eocd.writeUInt32LE(local.length + name.length + data.length, 16);
  return Buffer.concat([local, name, data, central, name, eocd]);
}

export class ProjectJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectJsonError";
  }
}

type ZipEntry = {
  name: string;
  method: number;
  flags: number;
  time: number;
  date: number;
  crc: number;
  compressed: Buffer;
  rawSize: number;
  versionMade: number;
  versionNeeded: number;
  internalAttr: number;
  externalAttr: number;
};

function readZipEntries(bytes: Buffer): ZipEntry[] {
  if (bytes.length < 22) throw new ProjectJsonError("Dit bestand is geen zip.");
  let eocd = -1;
  const min = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= min; i -= 1) {
    if (bytes.readUInt32LE(i) !== 0x06054b50) continue;
    if (i + 22 + bytes.readUInt16LE(i + 20) === bytes.length) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ProjectJsonError("Dit bestand is geen zip.");
  const count = bytes.readUInt16LE(eocd + 8);
  const total = bytes.readUInt16LE(eocd + 10);
  const cdSize = bytes.readUInt32LE(eocd + 12);
  const cdOffset = bytes.readUInt32LE(eocd + 16);
  if (count === 0xffff || total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new ProjectJsonError("Dit .tc-raam-bestand gebruikt Zip64.");
  }
  const entries: ZipEntry[] = [];
  let cursor = cdOffset;
  for (let n = 0; n < total; n += 1) {
    if (cursor + 46 > bytes.length || bytes.readUInt32LE(cursor) !== 0x02014b50) {
      throw new ProjectJsonError("Dit bestand is geen zip.");
    }
    const versionMade = bytes.readUInt16LE(cursor + 4);
    const versionNeeded = bytes.readUInt16LE(cursor + 6);
    const flags = bytes.readUInt16LE(cursor + 8);
    const method = bytes.readUInt16LE(cursor + 10);
    const time = bytes.readUInt16LE(cursor + 12);
    const date = bytes.readUInt16LE(cursor + 14);
    const crc = bytes.readUInt32LE(cursor + 16);
    const compSize = bytes.readUInt32LE(cursor + 20);
    const rawSize = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const internalAttr = bytes.readUInt16LE(cursor + 36);
    const externalAttr = bytes.readUInt32LE(cursor + 38);
    const localOffset = bytes.readUInt32LE(cursor + 42);
    const name = bytes.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    cursor += 46 + nameLength + extraLength + commentLength;
    if (flags & 1) throw new ProjectJsonError("Dit .tc-raam-bestand is versleuteld.");
    if (flags & 8) throw new ProjectJsonError("Dit .tc-raam-bestand kan niet worden bijgewerkt.");
    if (compSize === 0xffffffff || rawSize === 0xffffffff || localOffset === 0xffffffff) {
      throw new ProjectJsonError("Dit .tc-raam-bestand gebruikt Zip64.");
    }
    if (localOffset + 30 > bytes.length || bytes.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new ProjectJsonError("Dit bestand is geen zip.");
    }
    const dataStart = localOffset + 30 + bytes.readUInt16LE(localOffset + 26) + bytes.readUInt16LE(localOffset + 28);
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) throw new ProjectJsonError("Dit bestand is geen zip.");
    entries.push({
      name,
      method,
      flags,
      time,
      date,
      crc,
      compressed: Buffer.from(bytes.subarray(dataStart, dataEnd)),
      rawSize,
      versionMade,
      versionNeeded,
      internalAttr,
      externalAttr,
    });
  }
  return entries;
}

function writeZip(entries: ZipEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(entry.versionNeeded, 4);
    local.writeUInt16LE(entry.flags, 6);
    local.writeUInt16LE(entry.method, 8);
    local.writeUInt16LE(entry.time, 10);
    local.writeUInt16LE(entry.date, 12);
    local.writeUInt32LE(entry.crc, 14);
    local.writeUInt32LE(entry.compressed.length, 18);
    local.writeUInt32LE(entry.rawSize, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(entry.versionMade, 4);
    central.writeUInt16LE(entry.versionNeeded, 6);
    central.writeUInt16LE(entry.flags, 8);
    central.writeUInt16LE(entry.method, 10);
    central.writeUInt16LE(entry.time, 12);
    central.writeUInt16LE(entry.date, 14);
    central.writeUInt32LE(entry.crc, 16);
    central.writeUInt32LE(entry.compressed.length, 20);
    central.writeUInt32LE(entry.rawSize, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(entry.internalAttr, 36);
    central.writeUInt32LE(entry.externalAttr, 38);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, entry.compressed);
    centrals.push(central, name);
    offset += local.length + name.length + entry.compressed.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, eocd]);
}

/** Replace project.json and keep every other entry in the .tc-raam zip. */
export function replaceProjectJson(bytes: Buffer, payload: unknown): Buffer {
  const entries = readZipEntries(bytes);
  const index = entries.findIndex((entry) => entry.name === "project.json");
  if (index < 0) throw new ProjectJsonError("Dit bestand bevat geen project.json.");
  const raw = Buffer.from(JSON.stringify(payload), "utf8");
  const previous = entries[index];
  entries[index] = {
    ...previous,
    method: 8,
    flags: 0,
    crc: crc32(raw),
    compressed: deflateRawSync(raw),
    rawSize: raw.length,
    versionMade: previous?.versionMade || 20,
    versionNeeded: 20,
  };
  return writeZip(entries);
}

export function raamstudioArchive(
  prefill: DossierPrefill,
  draft: WorkspaceDraft,
  planNames: readonly string[],
  step?: WorkspaceStepId,
): Buffer {
  return zipProjectJson(buildRaamstudioPayload(prefill, draft, planNames, step));
}
