"use server";

import { revalidatePath } from "next/cache";

import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { setOrderFollowStatus } from "@/lib/projectleiding/order-follow-data";
import { SalesError } from "@/lib/sales/errors";

export async function setOrderFollowStatusAction(projectId: string, documentId: string, status: string) {
  try {
    const user = await requireAuthenticated();
    await setOrderFollowStatus(user, projectId, documentId, status);
    revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
    return { ok: true as const };
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
    if (error instanceof SalesError) {
      if (error.code === "notFound") return { error: "Dit project of dit bestand is niet gevonden." };
      if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
      if (error.code === "terminal") return { error: "Dit project is afgesloten." };
      if (error.code === "invalid") return { error: "Kies een volgende status op de lijn." };
      if (error.code === "changed") return { error: "De status is intussen gewijzigd. Laad de pagina opnieuw." };
    }
    console.error("[order-follow]", error);
    return { error: "De status kon niet worden bewaard." };
  }
}
