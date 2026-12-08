import { inflateRawSync } from "node:zlib";

/** `word/document.xml` from a docx. Null when the zip has no such entry. */
export function docxDocumentXml(bytes: Buffer): string | null {
  const xml = zipEntry(bytes, "word/document.xml");
  return xml ? xml.toString("utf8") : null;
}

function zipEntry(bytes: Buffer, name: string): Buffer | null {
  if (bytes.length < 22) return null;
  const eocd = findEocd(bytes);
  if (eocd == null || eocd + 22 > bytes.length) return null;
  const count = bytes.readUInt16LE(eocd + 10);
  let offset = bytes.readUInt32LE(eocd + 16);
  if (offset === 0xffffffff) return null;
  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50) return null;
    const method = bytes.readUInt16LE(offset + 10);
    const compSize = bytes.readUInt32LE(offset + 20);
    const nameLen = bytes.readUInt16LE(offset + 28);
    const extraLen = bytes.readUInt16LE(offset + 30);
    const commentLen = bytes.readUInt16LE(offset + 32);
    const localOffset = bytes.readUInt32LE(offset + 42);
    const entryName = bytes.toString("utf8", offset + 46, offset + 46 + nameLen);
    if (entryName.replace(/\\/g, "/") === name) return readLocal(bytes, localOffset, method, compSize);
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function findEocd(bytes: Buffer): number | null {
  const min = Math.max(0, bytes.length - 22 - 65535);
  for (let index = bytes.length - 22; index >= min; index -= 1) {
    if (bytes.readUInt32LE(index) === 0x06054b50) return index;
  }
  return null;
}

function readLocal(bytes: Buffer, offset: number, method: number, compSize: number): Buffer | null {
  if (offset + 30 > bytes.length || bytes.readUInt32LE(offset) !== 0x04034b50) return null;
  if (compSize === 0xffffffff) return null;
  const nameLen = bytes.readUInt16LE(offset + 26);
  const extraLen = bytes.readUInt16LE(offset + 28);
  const start = offset + 30 + nameLen + extraLen;
  const end = start + compSize;
  if (end > bytes.length) return null;
  const data = bytes.subarray(start, end);
  if (method === 0) return Buffer.from(data);
  if (method !== 8) return null;
  try {
    return inflateRawSync(data);
  } catch {
    return null;
  }
}
