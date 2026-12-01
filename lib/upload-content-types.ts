// Content types the app accepts for uploads, and the file extension each one
// is stored under. The extension comes from here, never from a filename.
export const UPLOAD_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/heic-sequence": "heic",
  "image/heif-sequence": "heif",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};

const HEIC_BY_EXTENSION: Record<string, string> = {
  heic: "image/heic",
  heif: "image/heif",
};

/** Extension for an allowed content type, or undefined. */
export function uploadExtension(contentType: string): string | undefined {
  const type = bareContentType(contentType);
  return Object.hasOwn(UPLOAD_EXTENSIONS, type) ? UPLOAD_EXTENSIONS[type] : undefined;
}

export function bareContentType(contentType: string): string {
  return contentType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function extensionOfName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

/**
 * Mime the upload is stored as. iPhone photos often arrive as .HEIC with an
 * empty browser type. Only that pair is filled in from the name.
 */
export function canonicalUploadType(fileName: string, contentType: string): string | null {
  const type = bareContentType(contentType);
  if (uploadExtension(type)) return type;
  if (type === "" || type === "application/octet-stream") {
    return HEIC_BY_EXTENSION[extensionOfName(fileName)] ?? null;
  }
  return null;
}
