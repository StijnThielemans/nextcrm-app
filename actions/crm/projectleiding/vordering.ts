"use server";

import { revalidatePath } from "next/cache";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import {
  createVorderingFactuur,
  saveVorderingMeerwerk,
  saveVorderingPercent,
  saveVorderingPercents,
} from "@/lib/projectleiding/vordering-data";
import type { MeerwerkInvoerRuw, PercentInvoer } from "@/lib/projectleiding/vordering";
import { SalesError } from "@/lib/sales/errors";

export type VorderingActie = { ok: true; factuur?: { id: string; nummer: string } } | { error: string };

function fout(error: unknown, fallback: string): VorderingActie {
  if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
  if (error instanceof SalesError) {
    if (error.code === "notFound") return { error: "Dit project is niet gevonden." };
    if (error.code === "forbidden") return { error: "Je hebt geen toegang." };
    if (error.code === "terminal") return { error: "Dit project is verloren." };
    if (error.code === "percent") return { error: "Vul op elke lijn een geheel procent van 0 tot 100 in." };
    if (error.code === "price") return { error: "Vul op de meerwerklijn een omschrijving en een prijs in." };
    if (error.code === "noAmount") return { error: "Er is geen bedrag uit de offerte of uit een meerwerklijn." };
  }
  console.error("[vordering]", error);
  return { error: fallback };
}

function ververs(projectId: string) {
  revalidatePath("/[locale]/(routes)/projectleiding/projecten/[projectId]", "page");
  revalidatePath("/[locale]/(routes)/facturatie", "page");
  for (const locale of ["nl", "fr", "en"]) {
    revalidatePath(`/${locale}/projectleiding/projecten/${projectId}`);
    revalidatePath(`/${locale}/facturatie`);
    revalidatePath(`/${locale}/facturatie/aanmaken`);
    revalidatePath(`/${locale}/facturatie/afdrukken`);
  }
}

export async function saveVorderingPercentAction(projectId: string, key: string, percent: number | null): Promise<VorderingActie> {
  try {
    const user = await requireAuthenticated();
    await saveVorderingPercent(user, projectId, key, percent);
    ververs(projectId);
    return { ok: true };
  } catch (error) {
    return fout(error, "Het procent kon niet worden bewaard.");
  }
}

export async function saveVorderingPercentsAction(projectId: string, percent: unknown): Promise<VorderingActie> {
  try {
    const user = await requireAuthenticated();
    await saveVorderingPercents(user, projectId, percent);
    ververs(projectId);
    return { ok: true };
  } catch (error) {
    return fout(error, "De procenten konden niet worden bewaard.");
  }
}

export async function saveVorderingMeerwerkAction(
  projectId: string,
  rows: { id: string; omschrijving: unknown; bedrag: unknown; percent: unknown }[],
): Promise<VorderingActie> {
  try {
    const user = await requireAuthenticated();
    await saveVorderingMeerwerk(user, projectId, rows);
    ververs(projectId);
    return { ok: true };
  } catch (error) {
    return fout(error, "Het meerwerk kon niet worden bewaard.");
  }
}

export async function createVorderingFactuurAction(
  projectId: string,
  input: { percents: PercentInvoer[]; meerwerk: MeerwerkInvoerRuw[] },
): Promise<VorderingActie> {
  try {
    const user = await requireAuthenticated();
    const factuur = await createVorderingFactuur(user, projectId, input);
    ververs(projectId);
    return { ok: true, factuur: { id: factuur.id, nummer: factuur.nummer } };
  } catch (error) {
    return fout(error, "De factuur kon niet worden klaargezet.");
  }
}
