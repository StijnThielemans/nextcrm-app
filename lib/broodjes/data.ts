import { Prisma } from "@prisma/client";
import { prismadb } from "@/lib/prisma";
import {
  broodjesNameKey,
  formatFriday,
  fridayKey,
  isValidBroodjesName,
  namePersonKey,
  normalizeBroodjesName,
  normalizeSandwich,
  pickWeighted,
  rosterOrder,
  userPersonKey,
  weightsFor,
  type FridayPick,
} from "@/lib/broodjes/fairness";
import type { BroodjesBoard, BroodjesLine, BroodjesPersonRow, BroodjesSpin, BroodjesSpinEntry } from "@/lib/broodjes/types";

export class BroodjesError extends Error {
  constructor(readonly code: "empty" | "unknown" | "duplicate" | "invalid" | "missing") {
    super(code);
    this.name = "BroodjesError";
  }
}

const HISTORY_LIMIT = 12;

type UserRow = { id: string; name: string | null; email: string };
type PersonRow = { id: string; name: string; nameKey: string; createdAt: Date };
type PickRow = { friday: string; name: string; personKey: string; lineup: string[] };
type SandwichRow = { personKey: string; name: string; sandwich: string };

function userLabel(user: UserRow): string {
  const name = user.name?.trim();
  return name || user.email;
}

function toBoard(
  friday: string,
  viewerId: string,
  users: UserRow[],
  custom: PersonRow[],
  picks: PickRow[],
  sandwiches: SandwichRow[],
): BroodjesBoard {
  const sandwichByKey = new Map(sandwiches.map((row) => [row.personKey, row]));
  const people: BroodjesPersonRow[] = [
    ...users
      .map((user) => {
        const key = userPersonKey(user.id);
        return {
          key,
          name: userLabel(user),
          userId: user.id,
          custom: false,
          customId: null,
          sandwich: sandwichByKey.get(key)?.sandwich ?? "",
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "nl-BE")),
    ...custom.map((row) => {
      const key = namePersonKey(row.name);
      return {
        key,
        name: row.name,
        userId: null,
        custom: true,
        customId: row.id,
        sandwich: sandwichByKey.get(key)?.sandwich ?? "",
      };
    }),
  ];
  const byKey = new Map(people.map((person) => [person.key, person]));
  const current = picks.find((pick) => pick.friday === friday) ?? null;
  const lineup: BroodjesLine[] = (current?.lineup ?? []).map((key) => {
    const person = byKey.get(key);
    const saved = sandwichByKey.get(key);
    return { key, name: saved?.name ?? person?.name ?? key, sandwich: saved?.sandwich ?? person?.sandwich ?? "" };
  });

  return {
    friday,
    fridayLabel: formatFriday(friday),
    viewerKey: userPersonKey(viewerId),
    people,
    history: picks
      .filter((pick) => pick.friday < friday)
      .slice(0, HISTORY_LIMIT)
      .map((pick) => ({ friday: pick.friday, label: formatFriday(pick.friday, "short"), name: pick.name })),
    currentPick: current ? { key: current.personKey, name: current.name } : null,
    lineup,
  };
}

async function loadBoard(viewerId: string, now = new Date()): Promise<BroodjesBoard> {
  const friday = fridayKey(now);
  const [users, custom, picks, sandwiches] = await Promise.all([
    prismadb.users.findMany({
      where: { userStatus: "ACTIVE", banned: false, role: { not: "partner" } },
      select: { id: true, name: true, email: true },
    }),
    prismadb.broodjesPerson.findMany({ orderBy: { createdAt: "asc" } }),
    prismadb.broodjesFridayPick.findMany({ orderBy: { friday: "desc" } }),
    prismadb.broodjesSandwich.findMany({ where: { friday } }),
  ]);
  return toBoard(friday, viewerId, users, custom, picks, sandwiches);
}

export async function getBroodjesBoard(viewerId: string, now = new Date()): Promise<BroodjesBoard> {
  return loadBoard(viewerId, now);
}

export async function addBroodjesPerson(viewerId: string, raw: string): Promise<{ board: BroodjesBoard; name: string }> {
  const name = normalizeBroodjesName(raw);
  if (!isValidBroodjesName(name)) throw new BroodjesError("invalid");
  const nameKey = broodjesNameKey(name);
  const users = await prismadb.users.findMany({
    where: { userStatus: "ACTIVE", banned: false, role: { not: "partner" } },
    select: { id: true, name: true, email: true },
  });
  if (users.some((user) => broodjesNameKey(userLabel(user)) === nameKey)) throw new BroodjesError("duplicate");
  try {
    await prismadb.broodjesPerson.create({ data: { name, nameKey } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new BroodjesError("duplicate");
    }
    throw error;
  }
  return { board: await loadBoard(viewerId), name };
}

export async function removeBroodjesPerson(viewerId: string, id: string): Promise<BroodjesBoard> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new BroodjesError("missing");
  }
  const existing = await prismadb.broodjesPerson.findUnique({ where: { id } });
  if (!existing) throw new BroodjesError("missing");
  await prismadb.broodjesPerson.delete({ where: { id } });
  return loadBoard(viewerId);
}

export async function saveBroodjesSandwich(viewerId: string, personKey: string, rawSandwich: string): Promise<BroodjesBoard> {
  const friday = fridayKey(new Date());
  const board = await loadBoard(viewerId);
  const person = board.people.find((row) => row.key === personKey);
  if (!person) throw new BroodjesError("unknown");
  const sandwich = normalizeSandwich(rawSandwich);
  await prismadb.broodjesSandwich.upsert({
    where: { friday_personKey: { friday, personKey } },
    create: { friday, personKey, name: person.name, sandwich },
    update: { name: person.name, sandwich },
  });
  return loadBoard(viewerId);
}

/**
 * Kiest één gekozen gebruiker en bewaart de bestelling van deze vrijdag.
 * `random` blijft op de server.
 */
export async function spinBroodjes(
  viewerId: string,
  entries: readonly BroodjesSpinEntry[],
  random: () => number = Math.random,
  now = new Date(),
): Promise<BroodjesSpin> {
  const friday = fridayKey(now);
  const board = await loadBoard(viewerId, now);
  const byKey = new Map(board.people.map((person) => [person.key, person]));
  const unique = new Map<string, string>();
  for (const entry of entries) {
    if (unique.has(entry.key)) continue;
    unique.set(entry.key, normalizeSandwich(entry.sandwich));
  }
  if (unique.size === 0) throw new BroodjesError("empty");
  const order = rosterOrder(
    board.people.map((person) => person.key),
    Array.from(unique.keys()),
  );
  if (order.length !== unique.size) throw new BroodjesError("unknown");
  const picks = await prismadb.broodjesFridayPick.findMany();
  const history: FridayPick[] = picks.map((pick) => ({ friday: pick.friday, personKey: pick.personKey }));
  const key = pickWeighted(order, weightsFor(order, history, friday), random);
  const name = byKey.get(key)?.name ?? key;
  const lines: BroodjesLine[] = order.map((personKey) => ({
    key: personKey,
    name: byKey.get(personKey)?.name ?? personKey,
    sandwich: unique.get(personKey) ?? "",
  }));

  for (const line of lines) {
    await prismadb.broodjesSandwich.upsert({
      where: { friday_personKey: { friday, personKey: line.key } },
      create: { friday, personKey: line.key, name: line.name, sandwich: line.sandwich },
      update: { name: line.name, sandwich: line.sandwich },
    });
  }

  try {
    await prismadb.broodjesFridayPick.upsert({
      where: { friday },
      create: { friday, name, personKey: key, lineup: order },
      update: { name, personKey: key, lineup: order },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await prismadb.broodjesFridayPick.update({ where: { friday }, data: { name, personKey: key, lineup: order } });
    } else {
      throw error;
    }
  }

  const next = await loadBoard(viewerId, now);
  return { key, name, order, lines, board: next };
}
