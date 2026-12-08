"use server";

import { revalidatePath } from "next/cache";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { SalesError } from "@/lib/sales/errors";
import { saveRenovationCalculatie, saveWerffotoNumbering, saveWerffotoPdf, suggestWerffotoOpening } from "@/lib/projectleiding/werffoto-data";
import type { RenovationLabelInput, RenovationMeasureInput } from "@/lib/projectleiding/renovation-calculatie";
import type { PhotoAnnotation } from "@/lib/projectleiding/werffoto-numbering";
import { parseWerffotoNumberingPayload, werffotoPdfPayload, type WerffotoPhotoScope } from "@/lib/projectleiding/werffoto-numbering";

const INVALID_NUMBER = "Gebruik bijvoorbeeld 0.1, 0.2a, -1.3b of P0.1.";

export async function suggestWerffotoOpeningAction(projectId: string, documentId: string, x: number, y: number) {
  try {
    const user = await requireAuthenticated();
    const points = await suggestWerffotoOpening(user, projectId, documentId, x, y);
    return { points };
  } catch (error) {
    console.error("[werffoto] segment", error);
    return { points: null };
  }
}

export async function saveWerffotoNumberingAction(
  projectId: string,
  input: { payload: string },
  photoScope: WerffotoPhotoScope,
) {
  try {
    const user = await requireAuthenticated();
    const saved = await saveWerffotoNumbering(user, projectId, parseWerffotoNumberingPayload(input), photoScope);
    revalidateWerffotos();
    return { ok: true as const, fileName: saved.fileName };
  } catch (error) {
    return fail(error, "De raamnummering kon niet worden opgeslagen.");
  }
}

export async function saveWerffotoPdfAction(
  projectId: string,
  input: { payload: string },
  photoScope: WerffotoPhotoScope,
) {
  try {
    const user = await requireAuthenticated();
    const saved = await saveWerffotoPdf(user, projectId, werffotoPdfPayload(input) ?? "", photoScope);
    revalidateWerffotos();
    return { ok: true as const, fileName: saved.fileName, documentId: saved.documentId };
  } catch (error) {
    return fail(error, "De PDF kon niet worden opgeslagen.");
  }
}

export async function saveRenovationCalculatieAction(
  dossierId: string,
  input: {
    photos: { name: string; annotations: PhotoAnnotation[] }[];
    measures: RenovationMeasureInput[];
    labels: RenovationLabelInput[];
  },
) {
  try {
    const user = await requireAuthenticated();
    await saveRenovationCalculatie(user, dossierId, input);
    revalidateWerffotos();
    revalidatePath("/[locale]/(routes)/crm/dossiers/[dossierId]", "page");
    return { ok: true as const };
  } catch (error) {
    return fail(error, "De maten en raaminfo konden niet worden opgeslagen.");
  }
}

function revalidateWerffotos() {
  revalidatePath("/[locale]/(routes)/projectleiding/werffotos", "page");
  revalidatePath("/[locale]/(routes)/projectleiding/werffotos/[projectId]", "page");
  revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
  revalidatePath("/[locale]/(routes)/crm/dossiers/[dossierId]/werffotos", "page");
}

function fail(error: unknown, fallback: string) {
  if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
  if (error instanceof SalesError) {
    if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
    if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
    if (error.code === "invalidNumber") return { error: INVALID_NUMBER };
    if (error.code === "missingFile") return { error: "Een foto uit Bestanden kon niet worden gelezen." };
    if (error.code === "tooLarge") return { error: "De foto's zijn te groot om bij Fotos op te slaan." };
    if (error.code === "invalidPdf") return { error: "De PDF is niet geldig." };
    if (error.code === "file") return { error: "Het bestand kon niet bij Fotos worden gezet." };
    if (error.code === "terminal") return { error: "Dit dossier is afgesloten." };
    if (error.code === "unreadable") return { error: "Het calculatieproject kon niet worden gelezen." };
  }
  console.error("[werffoto]", error);
  return { error: fallback };
}
