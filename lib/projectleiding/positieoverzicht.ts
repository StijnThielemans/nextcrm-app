/** Files dropped into the Positieoverzicht folder. Nothing is added when that folder is empty. */

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tif", ".tiff", ".heic", ".heif"]);

export type PositieFile = {
  id: string;
  name: string;
  kind: "pdf" | "image" | "other";
};

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return "";
  return name.slice(dot).toLowerCase();
}

export function positieoverzichtFiles(
  documents: readonly { id: string; name: string; category: string | null }[],
): PositieFile[] {
  const files: PositieFile[] = [];
  const seen = new Set<string>();
  for (const document of documents) {
    if (document.category !== "POSITIEOVERZICHT" || seen.has(document.id)) continue;
    seen.add(document.id);
    const ext = extension(document.name);
    const kind = ext === ".pdf" ? "pdf" : IMAGE_EXTENSIONS.has(ext) ? "image" : "other";
    files.push({ id: document.id, name: document.name, kind });
  }
  return files;
}
