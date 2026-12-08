"use server";

import { revalidatePath } from "next/cache";

import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { analyzeOrderConfirmation, markOrderDelivered, saveOrderDeliveryDate, unmarkOrderDelivered } from "@/lib/projectleiding/order-follow-data";
import { SalesError } from "@/lib/sales/errors";

function fail(error: unknown): { error: string } {
  if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
  if (error instanceof SalesError) {
    if (error.code === "notFound") return { error: "Dit project of dit bestand is niet gevonden." };
    if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
    if (error.code === "terminal") return { error: "Dit project is afgesloten." };
    if (error.code === "invalid") return { error: "Vul een leveringsdatum in." };
    if (error.code === "changed") return { error: "De status is intussen gewijzigd. Laad de pagina opnieuw." };
    if (error.code === "file") return { error: "Het bestand kon niet worden gelezen." };
  }
  console.error("[order-follow]", error);
  return { error: "De status kon niet worden bewaard." };
}

function refresh() {
  revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
}

export async function analyzeOrderConfirmationAction(projectId: string, documentId: string) {
  try {
    const user = await requireAuthenticated();
    const hints = await analyzeOrderConfirmation(user, projectId, documentId);
    return hints;
  } catch (error) {
    return fail(error);
  }
}

export async function saveOrderDeliveryDateAction(projectId: string, documentId: string, date: string) {
  try {
    const user = await requireAuthenticated();
    await saveOrderDeliveryDate(user, projectId, documentId, date);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function markOrderDeliveredAction(projectId: string, documentId: string, date: string) {
  try {
    const user = await requireAuthenticated();
    await markOrderDelivered(user, projectId, documentId, date);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function unmarkOrderDeliveredAction(projectId: string, documentId: string) {
  try {
    const user = await requireAuthenticated();
    await unmarkOrderDelivered(user, projectId, documentId);
    refresh();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}
