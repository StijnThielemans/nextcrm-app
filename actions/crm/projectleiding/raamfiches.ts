"use server";

import { revalidatePath } from "next/cache";

import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import type { MaterialRow } from "@/lib/projectleiding/material-list";
import { saveMaterialList, savePostInstallChecklist, saveRaamficheNote, saveRaamfichePdf } from "@/lib/projectleiding/raamfiche-data";
import type { PostInstallRow } from "@/lib/projectleiding/post-install-checklist";
import { previewWerffiche } from "@/lib/projectleiding/werffiche-data";
import { SalesError } from "@/lib/sales/errors";

export async function saveRaamficheNoteAction(projectId: string, input: { number: string; note: string }) {
  try {
    const user = await requireAuthenticated();
    await saveRaamficheNote(user, projectId, input.number, input.note);
    revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
    return { ok: true as const };
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
    if (error instanceof SalesError) {
      if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
      if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
      if (error.code === "terminal") return { error: "Dit project is afgesloten." };
      if (error.code === "missingFile") return { error: "Het .tc-raam-bestand ontbreekt." };
      if (error.code === "unreadable") return { error: "Het .tc-raam-bestand kon niet worden gelezen." };
      if (error.code === "invalidNumber") return { error: "Dat raam staat niet in het calculatieproject." };
      if (error.code === "file") return { error: "De opmerking kon niet worden bewaard." };
    }
    console.error("[raamfiche]", error);
    return { error: "De opmerking kon niet worden bewaard." };
  }
}

export async function savePostInstallChecklistAction(projectId: string, rows: PostInstallRow[]) {
  try {
    const user = await requireAuthenticated();
    await savePostInstallChecklist(user, projectId, rows);
    revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
    return { ok: true as const };
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
    if (error instanceof SalesError) {
      if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
      if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
      if (error.code === "terminal") return { error: "Dit project is afgesloten." };
      if (error.code === "missingFile") return { error: "Het .tc-raam-bestand ontbreekt." };
      if (error.code === "unreadable") return { error: "Het .tc-raam-bestand kon niet worden gelezen." };
      if (error.code === "invalidNumber") return { error: "Een raamnummer staat niet op dit project." };
      if (error.code === "file") return { error: "De checklist kon niet worden bewaard." };
    }
    console.error("[raamfiche] checklist", error);
    return { error: "De checklist kon niet worden bewaard." };
  }
}

export async function saveMaterialListAction(projectId: string, rows: MaterialRow[]) {
  try {
    const user = await requireAuthenticated();
    await saveMaterialList(user, projectId, rows);
    revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
    return { ok: true as const };
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
    if (error instanceof SalesError) {
      if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
      if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
      if (error.code === "terminal") return { error: "Dit project is afgesloten." };
      if (error.code === "missingFile") return { error: "Het .tc-raam-bestand ontbreekt." };
      if (error.code === "unreadable") return { error: "Het .tc-raam-bestand kon niet worden gelezen." };
      if (error.code === "invalidMaterial") return { error: "De materiaallijst klopt niet." };
      if (error.code === "file") return { error: "De materiaallijst kon niet worden bewaard." };
    }
    console.error("[raamfiche] materiaal", error);
    return { error: "De materiaallijst kon niet worden bewaard." };
  }
}

export async function previewWerfficheAction(projectId: string, input: { payload: string }) {
  try {
    const user = await requireAuthenticated();
    const pdf = await previewWerffiche(user, projectId, input.payload);
    return { ok: true as const, pdf };
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
    if (error instanceof SalesError) {
      if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
      if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
      if (error.code === "terminal") return { error: "Dit project is afgesloten." };
      if (error.code === "invalidPdf") return { error: "De PDF is niet geldig." };
      if (error.code === "file") return { error: "De werffiche kon niet worden gemaakt." };
    }
    console.error("[raamfiche] werffiche", error);
    return { error: "De werffiche kon niet worden gemaakt." };
  }
}

export async function saveRaamfichePdfAction(projectId: string, input: { payload: string }) {
  try {
    const user = await requireAuthenticated();
    const saved = await saveRaamfichePdf(user, projectId, input.payload);
    revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
    return { ok: true as const, fileName: saved.fileName };
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
    if (error instanceof SalesError) {
      if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
      if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
      if (error.code === "terminal") return { error: "Dit project is afgesloten." };
      if (error.code === "invalidPdf") return { error: "De PDF is niet geldig." };
      if (error.code === "file") return { error: "De werffiche kon niet worden bewaard." };
    }
    console.error("[raamfiche] pdf", error);
    return { error: "De werffiche kon niet worden bewaard." };
  }
}
