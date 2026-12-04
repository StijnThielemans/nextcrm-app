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
import { allowedKinds, statusFromPunches } from "@/lib/uren/state";
import type { PunchKind, PunchSource, PunchUser, StoredPunch, UrenBoard, UrenPunchView } from "@/lib/uren/types";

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

export async function loadBoard(viewer: PunchUser, role: string, now = new Date()): Promise<UrenBoard> {
  const isAdmin = role === "admin";
  const historyStart = brusselsDayStart(addCalendarDays(brusselsDayKey(now), -(HISTORY_DAYS - 1)));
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

  return {
    viewerName: personLabel(viewer.name, viewer.email),
    presence,
    allowed: allowedKinds(presence),
    punches: mine.map((row) => viewOf(row)),
    isAdmin,
    terminalReady: Boolean(process.env.DATAFOX_SECRET?.trim()),
    people,
    recent,
  };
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

