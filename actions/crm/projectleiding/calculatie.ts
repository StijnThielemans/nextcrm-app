"use server";

import { revalidatePath } from "next/cache";

import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { isCalculatieDocx, rememberCalculatieOverzicht } from "@/lib/projectleiding/calculatie-data";
import { SalesError } from "@/lib/sales/errors";
import { attachDossierDocument, deleteDossierDocument, type QuoteFile } from "@/lib/sales/service";

function fail(error: unknown): { error: string } {
  if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
  if (error instanceof SalesError) {
    if (error.code === "notFound") return { error: "Dit dossier of dit bestand is niet gevonden." };
    if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
    if (error.code === "terminal") return { error: "Dit dossier is afgesloten." };
    if (error.code === "fileType") return { error: "Dit bestandstype is niet toegestaan." };
  }
  console.error("[calculatie]", error);
  return { error: "Het calculatieoverzicht kon niet worden bewaard." };
}

function refresh() {
  revalidatePath("/[locale]/(routes)/crm/dossiers/[dossierId]", "page");
  revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
}

export async function uploadCalculatieOverzichtAction(
  dossierId: string,
  file: QuoteFile,
): Promise<{ id: string } | { error: string }> {
  if (!isCalculatieDocx(file)) return { error: "Alleen een calculatieoverzicht in Word (.docx) kan hier." };
  try {
    const user = await requireAuthenticated();
    const id = await attachDossierDocument(user, dossierId, { ...file, category: "CALCULATIE" });
    const lezing = await rememberCalculatieOverzicht(id);
    if (lezing.status === "ok") {
      refresh();
      return { id };
    }
    if (lezing.status === "geen") {
      await deleteDossierDocument(user, dossierId, id);
      return { error: "Dit Word-bestand is geen calculatieoverzicht." };
    }
    return { error: "Het bestand kon niet worden gelezen." };
  } catch (error) {
    return fail(error);
  }
}
