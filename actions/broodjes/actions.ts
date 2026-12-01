"use server";

import { revalidatePath } from "next/cache";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import {
  BroodjesError,
  addBroodjesPerson,
  removeBroodjesPerson,
  saveBroodjesSandwich,
  spinBroodjes,
} from "@/lib/broodjes/data";
import type { BroodjesBoard, BroodjesSpin, BroodjesSpinEntry } from "@/lib/broodjes/types";

const TEXT: Record<BroodjesError["code"], string> = {
  empty: "Kies eerst wie er is.",
  unknown: "Die gebruiker staat niet op het rad.",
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
    const user = await requireAuthenticated();
    const added = await addBroodjesPerson(user.id, name);
    refresh();
    return added;
  } catch (error) {
    return fail(error);
  }
}

export async function removeBroodjesNameAction(id: string): Promise<{ error: string } | { board: BroodjesBoard }> {
  try {
    const user = await requireAuthenticated();
    const board = await removeBroodjesPerson(user.id, id);
    refresh();
    return { board };
  } catch (error) {
    return fail(error);
  }
}

export async function saveBroodjesSandwichAction(
  personKey: string,
  sandwich: string,
): Promise<{ error: string } | { board: BroodjesBoard }> {
  try {
    const user = await requireAuthenticated();
    const board = await saveBroodjesSandwich(user.id, personKey, sandwich);
    refresh();
    return { board };
  } catch (error) {
    return fail(error);
  }
}

export async function spinBroodjesAction(entries: BroodjesSpinEntry[]): Promise<{ error: string } | BroodjesSpin> {
  try {
    const user = await requireAuthenticated();
    const spun = await spinBroodjes(user.id, entries);
    refresh();
    return spun;
  } catch (error) {
    return fail(error);
  }
}
