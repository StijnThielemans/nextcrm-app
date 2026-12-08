import { Prisma } from "@prisma/client";
import { prismadb } from "@/lib/prisma";
import { shownAddress, type ClockPlace } from "@/lib/uren/address";
import { applyBooking, DuplicateEventError, type PunchStore } from "@/lib/uren/apply";
import {
  dienstDoelLabel,
  EMPTY_DOEL_UREN,
  prestatiesOpDoel,
  projectDoelLabel,
  targetForPunch,
  type ClockTarget,
  type DoelPunch,
} from "@/lib/uren/doel";
import {
  addCalendarDays,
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
import type { ClockDoel, DoelUren, PunchKind, PunchSource, PunchUser, Regeling, StoredPunch, UrenBoard, UrenPunchView } from "@/lib/uren/types";

const HISTORY_DAYS = 14;

type PunchRow = {
  id: string;
  userId: string;
  kind: PunchKind;
  serverTime: Date;
  source: PunchSource;
  address?: string | null;
  doel?: string | null;
  user?: { id: string; name: string | null; email: string };
};

const DOEL_SELECT = {
  project: { select: { execution_project_number: true, name: true, project_city: true } },
  serviceDossier: { select: { number: true, title: true } },
} as const;

function doelLabelOf(row: {
  project?: { execution_project_number: string | null; name: string | null; project_city: string | null } | null;
  serviceDossier?: { number: string; title: string | null } | null;
}): string | null {
  if (row.project) return projectDoelLabel(row.project.execution_project_number, row.project.name, row.project.project_city);
  if (row.serviceDossier) return dienstDoelLabel(row.serviceDossier.number, row.serviceDossier.title);
  return null;
}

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
    address: shownAddress(row.kind, row.address),
    doel: row.doel ?? null,
  };
}

export function dayHeading(day: string): string {
  return formatDayLabel(day);
}

const store: PunchStore = {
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
          latitude: row.latitude,
          longitude: row.longitude,
          address: row.address,
          projectId: row.projectId,
          serviceDossierId: row.serviceDossierId,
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
  const aroundWindow = punchesWindow(now);
  const around = await prismadb.timePunch.findMany({
    where: { userId: viewer.id, serverTime: { gte: aroundWindow.start, lt: aroundWindow.end } },
    orderBy: { serverTime: "asc" },
    select: {
      kind: true,
      projectId: true,
      serviceDossierId: true,
      ...DOEL_SELECT,
    },
  });
  const presence = statusFromPunches(around.map((row) => row.kind));
  const openTarget = targetForPunch(presence === "away" ? "out" : "break_end", null, around);
  const openRow = presence === "away" ? null : [...around].reverse().find((row) => row.kind === "in") ?? null;
  const openDoel: ClockDoel | null = openRow && (openTarget.projectId || openTarget.serviceDossierId)
    ? {
        id: (openTarget.projectId ?? openTarget.serviceDossierId) as string,
        kind: openTarget.projectId ? "project" : "dienst",
        label: doelLabelOf(openRow) ?? (openTarget.projectId ? "Project" : "Dienstdossier"),
      }
    : null;
  const mine = await prismadb.timePunch.findMany({
    where: { userId: viewer.id, serverTime: { gte: historyStart } },
    orderBy: { serverTime: "asc" },
    select: {
      id: true,
      userId: true,
      kind: true,
      serverTime: true,
      source: true,
      address: true,
      ...DOEL_SELECT,
    },
  });

  let people: UrenBoard["people"] = [];
  let recent: UrenPunchView[] = [];
  if (isAdmin) {
    const users = await prismadb.users.findMany({
      where: { banned: false, role: { not: "partner" }, userStatus: "ACTIVE" },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: { id: true, name: true, email: true },
    });
    people = users.map((user) => ({
      id: user.id,
      label: personLabel(user.name, user.email),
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
        address: true,
        ...DOEL_SELECT,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    recent = rows.map((row) => viewOf({ ...row, doel: doelLabelOf(row) }));
  }

  const viewerName = personLabel(viewer.name, viewer.email);
  const roster = isAdmin ? people : [{ id: viewer.id, label: viewerName }];
  const [regelingRow, periodPunches, vacationRows, doelen] = await Promise.all([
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
    listClockDoelen(),
  ]);
  const regeling = regelingOf(regelingRow);

  return {
    viewerName,
    presence,
    allowed: allowedKinds(presence),
    punches: mine.map((row) => viewOf({ ...row, doel: doelLabelOf(row) })),
    isAdmin,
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
    doelen,
    openDoel,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listClockDoelen(): Promise<ClockDoel[]> {
  const [projects, dossiers] = await Promise.all([
    prismadb.crm_Opportunities.findMany({
      where: { execution_project_number: { not: null }, deletedAt: null },
      orderBy: { execution_project_number: "desc" },
      select: { id: true, execution_project_number: true, name: true, project_city: true },
    }),
    prismadb.crm_ServiceDossiers.findMany({
      orderBy: { number: "desc" },
      select: { id: true, number: true, title: true },
    }),
  ]);
  return [
    ...projects.map((row) => ({
      id: row.id,
      kind: "project" as const,
      label: projectDoelLabel(row.execution_project_number, row.name, row.project_city),
    })),
    ...dossiers.map((row) => ({
      id: row.id,
      kind: "dienst" as const,
      label: dienstDoelLabel(row.number, row.title),
    })),
  ];
}

export async function resolveClockTarget(
  input: { kind: "project" | "dienst"; id: string } | null,
): Promise<{ ok: true; projectId: string | null; serviceDossierId: string | null } | { ok: false; message: string }> {
  if (!input) return { ok: true, projectId: null, serviceDossierId: null };
  if (!UUID.test(input.id)) return { ok: false, message: "Kies een project of dienstdossier." };
  if (input.kind === "project") {
    const row = await prismadb.crm_Opportunities.findFirst({
      where: { id: input.id, execution_project_number: { not: null }, deletedAt: null },
      select: { id: true },
    });
    if (!row) return { ok: false, message: "Dat project staat niet in TILO." };
    return { ok: true, projectId: row.id, serviceDossierId: null };
  }
  const row = await prismadb.crm_ServiceDossiers.findUnique({
    where: { id: input.id },
    select: { id: true },
  });
  if (!row) return { ok: false, message: "Dat dienstdossier staat niet in TILO." };
  return { ok: true, projectId: null, serviceDossierId: row.id };
}

async function inheritedTarget(userId: string, kind: PunchKind, at: Date): Promise<ClockTarget> {
  const window = punchesWindow(at);
  const rows = await prismadb.timePunch.findMany({
    where: { userId, serverTime: { gte: window.start, lt: window.end } },
    orderBy: { serverTime: "asc" },
    select: { kind: true, projectId: true, serviceDossierId: true },
  });
  return targetForPunch(kind, null, rows);
}

export async function urenOpProject(projectId: string): Promise<DoelUren> {
  return urenOpDoel({ projectId, serviceDossierId: null });
}

export async function urenOpDossier(dossierId: string): Promise<DoelUren> {
  return urenOpDoel({ projectId: null, serviceDossierId: dossierId });
}

async function urenOpDoel(doel: { projectId: string | null; serviceDossierId: string | null }): Promise<DoelUren> {
  if (!doel.projectId && !doel.serviceDossierId) return { ...EMPTY_DOEL_UREN };
  const rows = await prismadb.timePunch.findMany({
    where: doel.projectId ? { projectId: doel.projectId } : { serviceDossierId: doel.serviceDossierId },
    orderBy: { serverTime: "asc" },
    select: {
      userId: true,
      kind: true,
      serverTime: true,
      projectId: true,
      serviceDossierId: true,
      user: { select: { name: true, email: true } },
    },
  });
  const punches: DoelPunch[] = rows.map((row) => ({
    userId: row.userId,
    label: personLabel(row.user.name, row.user.email),
    kind: row.kind,
    at: row.serverTime,
    projectId: row.projectId,
    serviceDossierId: row.serviceDossierId,
  }));
  return prestatiesOpDoel(punches, doel);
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
  location?: ClockPlace | null;
  doel?: { kind: "project" | "dienst"; id: string } | null;
  now?: Date;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const now = input.now ?? new Date();
  const chosen = input.kind === "in" ? await resolveClockTarget(input.doel ?? null) : { ok: true as const, projectId: null, serviceDossierId: null };
  if (!chosen.ok) return chosen;
  const target = input.kind === "in"
    ? { projectId: chosen.projectId, serviceDossierId: chosen.serviceDossierId }
    : await inheritedTarget(input.user.id, input.kind, now);
  const result = await applyBooking(store, {
    userId: input.user.id,
    kind: input.kind,
    deviceTime: null,
    eventId: input.eventId,
    source: input.source,
    location: input.location,
    target,
    now,
  });
  if (result.outcome === "stored" || result.outcome === "duplicate") return { ok: true };
  return { ok: false, message: result.detail };
}

