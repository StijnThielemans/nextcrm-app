import { Prisma } from "@prisma/client";
import { prismadb } from "@/lib/prisma";
import {
  BUILTIN_BROODJES_NAMES,
  broodjesNameKey,
  formatFriday,
  fridayKey,
  isValidBroodjesName,
  normalizeBroodjesName,
  pickWeighted,
  rosterOrder,
  weightsFor,
  type FridayPick,
} from "@/lib/broodjes/fairness";
import type { BroodjesBoard, BroodjesSpin } from "@/lib/broodjes/types";

export class BroodjesError extends Error {
  constructor(readonly code: "empty" | "unknown" | "duplicate" | "invalid" | "missing") {
    super(code);
    this.name = "BroodjesError";
  }
}

const HISTORY_LIMIT = 12;

type PersonRow = { id: string; name: string; createdAt: Date };
type PickRow = { friday: string; name: string };

function toBoard(friday: string, custom: PersonRow[], picks: PickRow[]): BroodjesBoard {
  const current = picks.find((pick) => pick.friday === friday) ?? null;
  return {
    friday,
    fridayLabel: formatFriday(friday),
    people: [
      ...BUILTIN_BROODJES_NAMES.map((name) => ({ id: null, name, custom: false })),
      ...custom.map((row) => ({ id: row.id, name: row.name, custom: true })),
    ],
    history: picks
      .filter((pick) => pick.friday < friday)
      .slice(0, HISTORY_LIMIT)
      .map((pick) => ({ friday: pick.friday, label: formatFriday(pick.friday, "short"), name: pick.name })),
    currentPick: current?.name ?? null,
  };
}

export async function getBroodjesBoard(now = new Date()): Promise<BroodjesBoard> {
  const friday = fridayKey(now);
  const [custom, picks] = await Promise.all([
    prismadb.broodjesPerson.findMany({ orderBy: { createdAt: "asc" } }),
    prismadb.broodjesFridayPick.findMany({ orderBy: { friday: "desc" } }),
  ]);
  return toBoard(friday, custom, picks);
}

export async function addBroodjesPerson(raw: string): Promise<{ board: BroodjesBoard; name: string }> {
  const name = normalizeBroodjesName(raw);
  if (!isValidBroodjesName(name)) throw new BroodjesError("invalid");
  const nameKey = broodjesNameKey(name);
  if (BUILTIN_BROODJES_NAMES.some((builtin) => broodjesNameKey(builtin) === nameKey)) {
    throw new BroodjesError("duplicate");
  }
  try {
    await prismadb.broodjesPerson.create({ data: { name, nameKey } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new BroodjesError("duplicate");
    }
    throw error;
  }
  return { board: await getBroodjesBoard(), name };
}

export async function removeBroodjesPerson(id: string): Promise<BroodjesBoard> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new BroodjesError("missing");
  }
  const existing = await prismadb.broodjesPerson.findUnique({ where: { id } });
  if (!existing) throw new BroodjesError("missing");
  await prismadb.broodjesPerson.delete({ where: { id } });
  return getBroodjesBoard();
}

/**
 * Kiest één aanwezige en bewaart die als de keuze van deze vrijdag.
 * `random` blijft op de server; de actie geeft hem niet door vanaf de browser.
 */
export async function spinBroodjes(
  selected: readonly string[],
  random: () => number = Math.random,
  now = new Date(),
): Promise<BroodjesSpin> {
  const friday = fridayKey(now);
  const custom = await prismadb.broodjesPerson.findMany({ orderBy: { createdAt: "asc" } });
  const roster = [...BUILTIN_BROODJES_NAMES, ...custom.map((row) => row.name)];
  const normalized = selected.map((name) => normalizeBroodjesName(name)).filter((name) => name.length > 0);
  const uniqueKeys = new Set(normalized.map((name) => broodjesNameKey(name)));
  if (uniqueKeys.size === 0) throw new BroodjesError("empty");
  const order = rosterOrder(roster, normalized);
  if (order.length !== uniqueKeys.size) throw new BroodjesError("unknown");

  const picks = await prismadb.broodjesFridayPick.findMany();
  const history: FridayPick[] = picks.map((pick) => ({ friday: pick.friday, name: pick.name }));
  const name = pickWeighted(order, weightsFor(order, history, friday), random);

  try {
    await prismadb.broodjesFridayPick.upsert({
      where: { friday },
      create: { friday, name },
      update: { name },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await prismadb.broodjesFridayPick.update({ where: { friday }, data: { name } });
    } else {
      throw error;
    }
  }

  return { name, order, board: await getBroodjesBoard(now) };
}
