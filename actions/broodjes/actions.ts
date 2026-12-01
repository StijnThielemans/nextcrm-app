"use server";

import { revalidatePath } from "next/cache";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { BroodjesError, addBroodjesPerson, removeBroodjesPerson, spinBroodjes } from "@/lib/broodjes/data";
import type { BroodjesBoard, BroodjesSpin } from "@/lib/broodjes/types";

const TEXT: Record<BroodjesError["code"], string> = {
  empty: "Duid minstens één iemand aan.",
  unknown: "Die naam staat niet op het rad.",
  duplicate: "Die naam staat er al bij.",
  invalid: "Geef een gewone naam, zonder extra tekens.",
  missing: "Die naam staat er niet meer bij.",
};

function fail(error: unknown): { error: string } {
  if (error instanceof AuthenticationError) return { error: "Je bent niet aangemeld." };
  if (error instanceof BroodjesError) return { error: TEXT[error.code] };
  console.error("[broodjes]", error);
  return { error: "Het rad hapert. Probeer nog eens." };
}

function refresh() {
  revalidatePath("/[locale]/(routes)/broodjes", "page");
}

export async function addBroodjesNameAction(name: string): Promise<{ error: string } | { board: BroodjesBoard; name: string }> {
  try {
    await requireAuthenticated();
    const added = await addBroodjesPerson(name);
    refresh();
    return added;
  } catch (error) {
    return fail(error);
  }
}

export async function removeBroodjesNameAction(id: string): Promise<{ error: string } | { board: BroodjesBoard }> {
  try {
    await requireAuthenticated();
    const board = await removeBroodjesPerson(id);
    refresh();
    return { board };
  } catch (error) {
    return fail(error);
  }
}

export async function spinBroodjesAction(selected: string[]): Promise<{ error: string } | BroodjesSpin> {
  try {
    await requireAuthenticated();
    const spun = await spinBroodjes(selected);
    refresh();
    return spun;
  } catch (error) {
    return fail(error);
  }
}
