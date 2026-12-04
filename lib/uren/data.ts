import { Prisma } from "@prisma/client";
import { prismadb } from "@/lib/prisma";
import { applyBooking, DuplicateEventError, type PunchStore } from "@/lib/uren/apply";
import {
  addCalendarDays,
  badgesMatch,
  brusselsDayKey,
  brusselsDayStart,
  formatClock,
  formatDayLabel,
  personLabel,
  punchesWindow,
} from "@/lib/uren/protocol";
import {
  EMPTY_REGELING,
  buildPrestaties,
  parseAnchor,
  parsePeriode,
  periodeBounds,
  shiftAnchor,
} from "@/lib/uren/prestaties";
import { allowedKinds, statusFromPunches } from "@/lib/uren/state";
import type { PunchKind, PunchSource, PunchUser, Regeling, StoredPunch, UrenBoard, UrenPunchView } from "@/lib/uren/types";

const HISTORY_DAYS = 14;

type PunchRow = {
  id: string;
  userId: string;
  kind: PunchKind;
  serverTime: Date;
  source: PunchSource;
  user?: { id: string; name: string | null; email: string };
};

function viewOf(row: PunchRow): UrenPunchView {
  return {
    id: row.id,
    userId: row.userId,
    label: row.user ? personLabel(row.user.name, row.user.email) : "",
    kind: row.kind,
    source: row.source,
    at: row.serverTime.toISOString(),
    day: brusselsDayKey(row.serverTime),
    timeLabel: formatClock(row.serverTime),
  };
}

export function dayHeading(day: string): string {
  return formatDayLabel(day);
}

const store: PunchStore = {
  async userByBadge(badge) {
    const users = await prismadb.users.findMany({
      where: { transponderId: { not: null }, banned: false, role: { not: "partner" } },
      select: { id: true, name: true, email: true, transponderId: true },
    });
    const hit = users.find((user) => user.transponderId && badgesMatch(user.transponderId, badge));
    return hit ? { id: hit.id, name: hit.name, email: hit.email } : null;
  },
  async userById(id) {
    const user = await prismadb.users.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, banned: true, role: true },
    });
    if (!user || user.banned || user.role === "partner") return null;
    return { id: user.id, name: user.name, email: user.email };
  },
  async punchesAround(userId, at) {
    const window = punchesWindow(at);
    const rows = await prismadb.timePunch.findMany({
      where: { userId, serverTime: { gte: window.start, lt: window.end } },
      orderBy: { serverTime: "asc" },
      select: { kind: true, serverTime: true },
    });
    return rows.map((row) => ({ kind: row.kind, serverTime: row.serverTime }));
  },
  async findEvent(userId, eventId) {
    const row = await prismadb.timePunch.findUnique({
      where: { userId_clientEventId: { userId, clientEventId: eventId } },
      select: { id: true, kind: true },
    });
    return row;
  },
  async insert(row: Omit<StoredPunch, "id">) {
    try {
      const created = await prismadb.timePunch.create({
        data: {
          userId: row.userId,
          kind: row.kind,
          serverTime: row.serverTime,
          deviceTime: row.deviceTime,
          source: row.source,
          clientEventId: row.clientEventId,
          note: row.note,
        },
        select: { id: true },
      });
      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new DuplicateEventError();
      }
      throw error;
    }
  },
};

export function terminalStore(): PunchStore {
  return store;
}

const REGELING_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

function regelingOf(row: Regeling | null): Regeling {
  if (!row) return { ...EMPTY_REGELING };
  return {
    mon: row.mon,
    tue: row.tue,
    wed: row.wed,
    thu: row.thu,
    fri: row.fri,
    sat: row.sat,
    sun: row.sun,
  };
}

export async function loadBoard(
  viewer: PunchUser,
  role: string,
  now = new Date(),
  query: { periode?: string; dag?: string } = {},
): Promise<UrenBoard> {
  const isAdmin = role === "admin";
  const today = brusselsDayKey(now);
  const periode = parsePeriode(query.periode);
  const anchor = parseAnchor(query.dag, today);
  const bounds = periodeBounds(anchor, periode);
  const historyStart = brusselsDayStart(addCalendarDays(today, -(HISTORY_DAYS - 1)));
  const around = await prismadb.timePunch.findMany({
    where: { userId: viewer.id, serverTime: { gte: punchesWindow(now).start, lt: punchesWindow(now).end } },
    orderBy: { serverTime: "asc" },
    select: { kind: true },
  });
  const presence = statusFromPunches(around.map((row) => row.kind));
  const mine = await prismadb.timePunch.findMany({
    where: { userId: viewer.id, serverTime: { gte: historyStart } },
    orderBy: { serverTime: "asc" },
    select: { id: true, userId: true, kind: true, serverTime: true, source: true },
  });

  let people: UrenBoard["people"] = [];
  let recent: UrenPunchView[] = [];
  if (isAdmin) {
    const users = await prismadb.users.findMany({
      where: { banned: false, role: { not: "partner" }, userStatus: "ACTIVE" },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: { id: true, name: true, email: true, transponderId: true },
    });
    people = users.map((user) => ({
      id: user.id,
      label: personLabel(user.name, user.email),
      transponder: user.transponderId ?? "",
    }));
    const rows = await prismadb.timePunch.findMany({
      where: { serverTime: { gte: historyStart } },
      orderBy: { serverTime: "desc" },
      select: {
        id: true,
        userId: true,
        kind: true,
        serverTime: true,
        source: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    recent = rows.map(viewOf);
  }

  const viewerName = personLabel(viewer.name, viewer.email);
  const roster = isAdmin ? people : [{ id: viewer.id, label: viewerName, transponder: "" }];
  const [regelingRow, periodPunches, vacationRows] = await Promise.all([
    prismadb.urenRegeling.findFirst({
      select: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: true, sun: true },
    }),
    prismadb.timePunch.findMany({
      where: {
        userId: isAdmin ? undefined : viewer.id,
        serverTime: {
          gte: brusselsDayStart(addCalendarDays(bounds.start, -1)),
          lt: brusselsDayStart(addCalendarDays(bounds.end, 2)),
        },
      },
      orderBy: { serverTime: "asc" },
      select: { userId: true, kind: true, serverTime: true },
    }),
    prismadb.vakantiedag.findMany({
      where: isAdmin ? {} : { userId: viewer.id },
      orderBy: [{ day: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        userId: true,
        day: true,
        user: { select: { name: true, email: true } },
      },
    }),
  ]);
  const regeling = regelingOf(regelingRow);

  return {
    viewerName,
    presence,
    allowed: allowedKinds(presence),
    punches: mine.map((row) => viewOf(row)),
    isAdmin,
    terminalReady: Boolean(process.env.DATAFOX_SECRET?.trim()),
    people,
    recent,
    periode,
    anchor,
    periodeLabel: bounds.label,
    prevAnchor: shiftAnchor(anchor, periode, -1),
    nextAnchor: shiftAnchor(anchor, periode, 1),
    prestaties: buildPrestaties({
      people: roster.map((person) => ({ id: person.id, label: person.label })),
      punches: periodPunches.map((row) => ({ userId: row.userId, kind: row.kind, at: row.serverTime })),
      regeling,
      vakantie: vacationRows
        .filter((row) => row.day >= bounds.start && row.day <= bounds.end)
        .map((row) => ({ userId: row.userId, day: row.day })),
      start: bounds.start,
      end: bounds.end,
      alwaysUserId: viewer.id,
    }),
    regeling,
    vakanties: vacationRows.map((row) => ({
      id: row.id,
      userId: row.userId,
      label: personLabel(row.user.name, row.user.email),
      day: row.day,
      dayLabel: formatDayLabel(row.day),
    })),
  };
}

export async function saveRegeling(raw: Record<string, number | null>): Promise<{ ok: true } | { ok: false; message: string }> {
  const data: Regeling = { ...EMPTY_REGELING };
  for (const key of REGELING_KEYS) {
    const value = raw[key];
    if (value == null) continue;
    if (!Number.isInteger(value) || value < 0 || value > 24 * 60) return { ok: false, message: "Ongeldige uren." };
    data[key] = value;
  }
  const existing = await prismadb.urenRegeling.findFirst({ select: { id: true } });
  if (existing) await prismadb.urenRegeling.update({ where: { id: existing.id }, data });
  else await prismadb.urenRegeling.create({ data });
  return { ok: true };
}

export async function addVakantie(
  actor: PunchUser & { role: string },
  userId: string,
  day: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, message: "Kies een dag." };
  const targetId = actor.role === "admin" ? userId : actor.id;
  if (actor.role !== "admin" && userId && userId !== actor.id) {
    return { ok: false, message: "Dat kan alleen voor jezelf." };
  }
  const target = await prismadb.users.findUnique({
    where: { id: targetId },
    select: { id: true, banned: true, role: true, userStatus: true },
  });
  if (!target || target.banned || target.role === "partner" || target.userStatus !== "ACTIVE") {
    return { ok: false, message: "Die gebruiker staat niet in TILO." };
  }
  try {
    await prismadb.vakantiedag.create({ data: { userId: target.id, day } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: true };
    throw error;
  }
  return { ok: true };
}

export async function removeVakantie(
  actor: PunchUser & { role: string },
  id: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const row = await prismadb.vakantiedag.findUnique({ where: { id }, select: { id: true, userId: true } });
  if (!row) return { ok: true };
  if (actor.role !== "admin" && row.userId !== actor.id) {
    return { ok: false, message: "Dat kan alleen een beheerder." };
  }
  await prismadb.vakantiedag.delete({ where: { id: row.id } });
  return { ok: true };
}

export async function punchForUser(input: {
  user: PunchUser;
  kind: PunchKind;
  eventId: string;
  source: Extract<PunchSource, "phone" | "desktop">;
  now?: Date;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await applyBooking(store, {
    userId: input.user.id,
    kind: input.kind,
    deviceTime: null,
    eventId: input.eventId,
    source: input.source,
    now: input.now ?? new Date(),
  });
  if (result.outcome === "stored" || result.outcome === "duplicate") return { ok: true };
  return { ok: false, message: result.detail };
}

export async function saveTransponder(userId: string, raw: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const value = raw.trim();
  if (value.length > 64) return { ok: false, message: "Dat nummer is te lang." };
  const target = await prismadb.users.findUnique({
    where: { id: userId },
    select: { id: true, role: true, banned: true },
  });
  if (!target || target.banned || target.role === "partner") {
    return { ok: false, message: "Die gebruiker staat niet in TILO." };
  }
  if (value) {
    const others = await prismadb.users.findMany({
      where: { transponderId: { not: null }, NOT: { id: userId } },
      select: { transponderId: true },
    });
    if (others.some((user) => user.transponderId && badgesMatch(user.transponderId, value))) {
      return { ok: false, message: "Die badge hoort al bij iemand." };
    }
  }
  await prismadb.users.update({
    where: { id: userId },
    data: { transponderId: value || null },
  });
  return { ok: true };
}

