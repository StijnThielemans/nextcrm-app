import type { AuthzUser } from "@/lib/authz";
import { heicToJpeg, isHeicName, looksLikeHeic } from "@/lib/documents/heic";
import { readDocumentBytesById } from "@/lib/documents/read-bytes";
import { SalesError } from "@/lib/sales/errors";
import { getProjectScreen } from "@/lib/sales/projects";
import { emptyMaterialList } from "./material-list";
import { maskOrderPrices } from "./order-prices";
import { positieoverzichtFiles } from "./positieoverzicht";
import { getRaamfiches } from "./raamfiche-data";
import { composeWerffichePdf, type WerfficheFile } from "./werffiche-pdf";
import { werfficheCoverLines } from "./werffiche-cover";

const FICHE_BYTE_LIMIT = 12_000_000;
const WERFFICHE_BYTE_LIMIT = 24_000_000;

function isPdf(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function orderPdfs(documents: readonly { id: string; name: string; category: string | null }[]) {
  const files: { id: string; name: string }[] = [];
  const seen = new Set<string>();
  for (const document of documents) {
    if (document.category !== "BESTELLINGEN" || seen.has(document.id)) continue;
    if (!document.name.toLowerCase().endsWith(".pdf")) continue;
    seen.add(document.id);
    files.push({ id: document.id, name: document.name });
  }
  return files;
}

async function positieFile(name: string, bytes: Buffer): Promise<Uint8Array | null> {
  if (isPdf(bytes) || isJpeg(bytes) || isPng(bytes)) return bytes;
  if (!isHeicName(name) && !looksLikeHeic(bytes)) return null;
  return heicToJpeg(bytes);
}

/** The fiche pages the browser already drew, wrapped with the project sheet. */
export async function previewWerffiche(
  user: AuthzUser,
  projectId: string,
  ficheBase64: string,
): Promise<string> {
  const project = await getProjectScreen(user, projectId);
  if (!project) throw new SalesError("notFound");
  if (project.status === "VERLOREN") throw new SalesError("terminal");
  let fiches: Uint8Array | null = null;
  if (ficheBase64) {
    const bytes = Buffer.from(ficheBase64, "base64");
    if (bytes.length < 8 || bytes.length > FICHE_BYTE_LIMIT || !isPdf(bytes)) throw new SalesError("invalidPdf");
    fiches = bytes;
  }
  const board = await getRaamfiches(user, projectId);
  const positie: WerfficheFile[] = [];
  for (const file of positieoverzichtFiles(project.documents)) {
    if (file.kind === "other") continue;
    const bytes = await readDocumentBytesById(file.id).catch(() => null);
    if (!bytes?.length) continue;
    const prepared = await positieFile(file.name, bytes);
    if (prepared) positie.push({ name: file.name, bytes: prepared });
  }
  const orders: WerfficheFile[] = [];
  for (const file of orderPdfs(project.documents)) {
    const bytes = await readDocumentBytesById(file.id).catch(() => null);
    if (!bytes?.length || !isPdf(bytes)) continue;
    const masked = await maskOrderPrices(bytes);
    if (masked) orders.push({ name: file.name, bytes: masked });
  }
  const pdf = await composeWerffichePdf({
    cover: werfficheCoverLines(project),
    materials: board.materials.length ? board.materials : emptyMaterialList(),
    checklist: board.checklist,
    fiches,
    positie,
    orders,
  });
  if (pdf.length > WERFFICHE_BYTE_LIMIT) throw new SalesError("file");
  return Buffer.from(pdf).toString("base64");
}
