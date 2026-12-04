"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { prismadb } from "@/lib/prisma";
import { loadBoard, punchForUser, addVakantie as writeVakantie, removeVakantie as dropVakantie, saveRegeling as writeRegeling, saveTransponder as writeTransponder } from "@/lib/uren/data";
import { parseUrenInput } from "@/lib/uren/prestaties";
import { sourceFromUserAgent } from "@/lib/uren/protocol";
import type { PunchKind, PunchUser, UrenBoard } from "@/lib/uren/types";

const KINDS: readonly PunchKind[] = ["in", "out", "break_start", "break_end"];
const REGELING_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type UrenActionResult =
  | { ok: true; board: UrenBoard }
  | { ok: false; message: string; board: UrenBoard | null };

type ViewQuery = { periode?: string; dag?: string };

async function viewer(): Promise<PunchUser & { role: string }> {
  const auth = await requireAuthenticated();
  const user = await prismadb.users.findUnique({
    where: { id: auth.id },
    select: { id: true, name: true, email: true, role: true, banned: true },
  });
  if (!user || user.banned || user.role === "partner") throw new AuthenticationError();
  return user;
}

function refresh() {
  revalidatePath("/[locale]/(routes)/uren", "page");
}

async function currentBoard(user: PunchUser & { role: string }, query?: ViewQuery) {
  return loadBoard(user, user.role, new Date(), query ?? {});
}

export async function clockPunch(kind: string, eventId: string, periode?: string, dag?: string): Promise<UrenActionResult> {
  let user: PunchUser & { role: string };
  try {
    user = await viewer();
  } catch (error) {
    if (error instanceof AuthenticationError) return { ok: false, message: "Meld je eerst aan.", board: null };
    throw error;
  }
  const query = { periode, dag };
  const validKind = KINDS.includes(kind as PunchKind);
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(eventId);
  if (!validKind || !validId) {
    return { ok: false, message: "Ongeldige boeking", board: await currentBoard(user, query) };
  }
  const agent = (await headers()).get("user-agent") || "";
  const result = await punchForUser({
    user,
    kind: kind as PunchKind,
    eventId: `web-${eventId}`,
    source: sourceFromUserAgent(agent),
  });
  const board = await currentBoard(user, query);
  refresh();
  if (!result.ok) return { ok: false, message: result.message, board };
  return { ok: true, board };
}

export async function saveBadge(userId: string, transponder: string, periode?: string, dag?: string): Promise<UrenActionResult> {
  let user: PunchUser & { role: string };
  try {
    user = await viewer();
  } catch (error) {
    if (error instanceof AuthenticationError) return { ok: false, message: "Meld je eerst aan.", board: null };
    throw error;
  }
  const query = { periode, dag };
  if (user.role !== "admin") {
    return { ok: false, message: "Dat kan alleen een beheerder.", board: await currentBoard(user, query) };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return { ok: false, message: "Die gebruiker staat niet in TILO.", board: await currentBoard(user, query) };
  }
  const saved = await writeTransponder(userId, transponder);
  const board = await currentBoard(user, query);
  refresh();
  if (!saved.ok) return { ok: false, message: saved.message, board };
  return { ok: true, board };
}

export async function saveRegeling(
  values: Record<string, string>,
  periode?: string,
  dag?: string,
): Promise<UrenActionResult> {
  let user: PunchUser & { role: string };
  try {
    user = await viewer();
  } catch (error) {
    if (error instanceof AuthenticationError) return { ok: false, message: "Meld je eerst aan.", board: null };
    throw error;
  }
  const query = { periode, dag };
  if (user.role !== "admin") {
    return { ok: false, message: "Dat kan alleen een beheerder.", board: await currentBoard(user, query) };
  }
  const parsed: Record<string, number | null> = {};
  for (const key of REGELING_KEYS) {
    const value = parseUrenInput(values[key] ?? "");
    if (value === "invalid") return { ok: false, message: "Ongeldige uren.", board: await currentBoard(user, query) };
    parsed[key] = value;
  }
  const saved = await writeRegeling(parsed);
  const board = await currentBoard(user, query);
  refresh();
  if (!saved.ok) return { ok: false, message: saved.message, board };
  return { ok: true, board };
}

export async function addVakantie(userId: string, day: string, periode?: string, dag?: string): Promise<UrenActionResult> {
  let user: PunchUser & { role: string };
  try {
    user = await viewer();
  } catch (error) {
    if (error instanceof AuthenticationError) return { ok: false, message: "Meld je eerst aan.", board: null };
    throw error;
  }
  const query = { periode, dag };
  const saved = await writeVakantie(user, userId, day);
  const board = await currentBoard(user, query);
  refresh();
  if (!saved.ok) return { ok: false, message: saved.message, board };
  return { ok: true, board };
}

export async function removeVakantie(id: string, periode?: string, dag?: string): Promise<UrenActionResult> {
  let user: PunchUser & { role: string };
  try {
    user = await viewer();
  } catch (error) {
    if (error instanceof AuthenticationError) return { ok: false, message: "Meld je eerst aan.", board: null };
    throw error;
  }
  const query = { periode, dag };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { ok: false, message: "Die vakantiedag staat er niet.", board: await currentBoard(user, query) };
  }
  const saved = await dropVakantie(user, id);
  const board = await currentBoard(user, query);
  refresh();
  if (!saved.ok) return { ok: false, message: saved.message, board };
  return { ok: true, board };
}
