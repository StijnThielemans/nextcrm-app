import { bareContentType, extensionOfName } from "@/lib/upload-content-types";

const HEIC_MIMES = new Set(["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"]);
const HEIC_EXTENSIONS = new Set(["heic", "heif"]);

export function isHeicMime(mime: string | null | undefined): boolean {
  return HEIC_MIMES.has(bareContentType(mime ?? ""));
}

export function isHeicName(fileName: string | null | undefined): boolean {
  return HEIC_EXTENSIONS.has(extensionOfName(fileName ?? ""));
}

/** A stored file the browser should see as a JPEG. */
export function isHeicDocument(fileName: string | null | undefined, mime: string | null | undefined): boolean {
  return isHeicName(fileName) || isHeicMime(mime);
}

/** ISO-BMFF brand used by iPhone HEIC/HEIF. AVIF is left alone. */
export function looksLikeHeic(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  if (ascii(bytes, 4, 8) !== "ftyp") return false;
  const size = readSize(bytes);
  const end = Math.min(bytes.length, Math.max(16, size));
  const brands = ascii(bytes, 8, end).toLowerCase();
  return brands.includes("heic") || brands.includes("heix") || brands.includes("hevc") || brands.includes("mif1");
}

export function jpegFileName(fileName: string): string {
  const base = fileName.trim() || "foto.heic";
  if (/\.heic$/i.test(base) || /\.heif$/i.test(base)) return base.replace(/\.hei[cf]$/i, ".jpg");
  return `${base}.jpg`;
}

type HeicConvert = (options: {
  buffer: Uint8Array;
  format: "JPEG";
  quality?: number;
}) => Promise<ArrayBuffer | Uint8Array>;

/** JPEG bytes a browser can draw, or null when the file is not a readable HEIC. */
export async function heicToJpeg(bytes: Uint8Array): Promise<Buffer | null> {
  if (!looksLikeHeic(bytes)) return null;
  try {
    const loaded = await import("heic-convert");
    const convert = (loaded.default ?? loaded) as HeicConvert;
    const output = await convert({ buffer: bytes, format: "JPEG", quality: 0.9 });
    const jpeg = Buffer.from(output);
    if (jpeg.length < 3 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) return null;
    return jpeg;
  } catch {
    return null;
  }
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let text = "";
  for (let i = start; i < end && i < bytes.length; i += 1) text += String.fromCharCode(bytes[i]);
  return text;
}

function readSize(bytes: Uint8Array): number {
  return (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];
}
