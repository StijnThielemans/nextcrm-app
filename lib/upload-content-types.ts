// Content types the app accepts for uploads, and the file extension each one
// is stored under. The extension comes from the content type, never from a
// filename, except HEIC/HEIF when the browser type is empty, octet-stream,
// or already image/heic or image/heif.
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

const HEIC_CANONICAL: Record<string, string> = {
  "image/heic": "image/heic",
  "image/heif": "image/heif",
  "image/heic-sequence": "image/heic",
  "image/heif-sequence": "image/heif",
};

/**
 * Mime the upload is stored as. iPhone photos often arrive as .HEIC with an
 * empty browser type. The name is used only for an empty type, octet-stream,
 * or a type that is already HEIC/HEIF. The stored mime is image/heic or image/heif.
 */
export function canonicalUploadType(fileName: string, contentType: string): string | null {
  const type = bareContentType(contentType);
  const named = HEIC_BY_EXTENSION[extensionOfName(fileName)];
  if (named && (type === "" || type === "application/octet-stream" || HEIC_CANONICAL[type])) return named;
  if (HEIC_CANONICAL[type]) return HEIC_CANONICAL[type];
  if (uploadExtension(type)) return type;
  return null;
}

/** Avatars are shown in the browser. HEIC is a document photo, not a public avatar. */
export function isAvatarImage(mimeType: string): boolean {
  return mimeType === "image/jpeg" || mimeType === "image/png" || mimeType === "image/gif" || mimeType === "image/webp";
}
