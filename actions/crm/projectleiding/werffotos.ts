"use server";

import { revalidatePath } from "next/cache";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { SalesError } from "@/lib/sales/errors";
import { saveWerffotoNumbering } from "@/lib/projectleiding/werffoto-data";

const INVALID_NUMBER = "Gebruik bijvoorbeeld 0.1, 0.2a, -1.3b of P0.1.";

export async function saveWerffotoNumberingAction(projectId: string, input: unknown) {
  try {
    const user = await requireAuthenticated();
    await saveWerffotoNumbering(user, projectId, input);
  } catch (error) {
    if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
    if (error instanceof SalesError) {
      if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
      if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
      if (error.code === "invalidNumber") return { error: INVALID_NUMBER };
    }
    console.error("[werffoto]", error);
    return { error: "De raamnummering kon niet worden opgeslagen." };
  }
  revalidatePath("/[locale]/(routes)/projectleiding/werffotos", "page");
  revalidatePath("/[locale]/(routes)/projectleiding/werffotos/[projectId]", "page");
  return { ok: true as const };
}
