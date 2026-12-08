import { formatMinutes, workedSpans } from "@/lib/uren/prestaties";
import { brusselsDayKey, formatClock, formatDayLabel } from "@/lib/uren/protocol";
import { statusFromPunches } from "@/lib/uren/state";
import type { ClockDoelKind, DoelUren, PunchKind } from "@/lib/uren/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const EMPTY_DOEL_UREN: DoelUren = {
  spans: [],
  open: [],
  totalMinutes: null,
  totalLabel: null,
};

export type ClockTarget = {
  projectId: string | null;
  serviceDossierId: string | null;
};

export type DoelPunch = ClockTarget & {
  userId: string;
  label: string;
  kind: PunchKind;
  at: Date;
};

export function projectDoelLabel(number: string | null, name: string | null, city: string | null): string {
  const extra = name?.trim() || city?.trim() || "";
  return [number?.trim(), extra].filter(Boolean).join(" · ") || "Project";
}

export function dienstDoelLabel(number: string, title: string | null): string {
  const extra = title?.trim() || "";
  return [number.trim(), extra].filter(Boolean).join(" · ") || "Dienstdossier";
}

/** `project:<uuid>` of `dienst:<uuid>`. Iets anders is geen keuze. */
export function parseDoelKey(value: string | null | undefined): { kind: ClockDoelKind; id: string } | null {
  if (!value) return null;
  const match = /^(project|dienst):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(value.trim());
  if (!match || !UUID.test(match[2])) return null;
  return { kind: match[1].toLowerCase() as ClockDoelKind, id: match[2] };
}

/**
 * Een inklok gebruikt de gekozen bestemming.
 * Uitklok en pauze kopiëren de open inklok. Zonder open inklok blijft de stempel leeg.
 */
export function targetForPunch(
  kind: PunchKind,
  chosen: ClockTarget | null,
  prior: readonly (ClockTarget & { kind: PunchKind })[],
): ClockTarget {
  const empty: ClockTarget = { projectId: null, serviceDossierId: null };
  if (kind === "in") {
    const projectId = chosen?.projectId ?? null;
    const serviceDossierId = chosen?.serviceDossierId ?? null;
    if (projectId && serviceDossierId) return empty;
    return { projectId, serviceDossierId };
  }
  if (statusFromPunches(prior.map((row) => row.kind)) === "away") return empty;
  for (let index = prior.length - 1; index >= 0; index -= 1) {
    const row = prior[index];
    if (row.kind !== "in") continue;
    return { projectId: row.projectId, serviceDossierId: row.serviceDossierId };
  }
  return empty;
}

/** Uren die op dit project of dienstdossier geklokt zijn. Andere stempels tellen niet mee. */
export function prestatiesOpDoel(
  punches: readonly DoelPunch[],
  doel: { projectId?: string | null; serviceDossierId?: string | null },
): DoelUren {
  const projectId = doel.projectId ?? null;
  const serviceDossierId = doel.serviceDossierId ?? null;
  if ((!projectId && !serviceDossierId) || (projectId && serviceDossierId)) return { ...EMPTY_DOEL_UREN };
  const matched = punches.filter((punch) =>
    (projectId ? punch.projectId === projectId : punch.serviceDossierId === serviceDossierId),
  );
  const byUser = new Map<string, { label: string; points: { kind: PunchKind; at: Date }[] }>();
  for (const punch of matched) {
    const row = byUser.get(punch.userId) ?? { label: punch.label, points: [] };
    row.points.push({ kind: punch.kind, at: punch.at });
    byUser.set(punch.userId, row);
  }
  const spans: DoelUren["spans"] = [];
  const open: DoelUren["open"] = [];
  for (const [userId, row] of byUser) {
    const work = workedSpans(row.points);
    for (const span of work.spans) spans.push({ userId, label: row.label, ...span });
    if (work.openSince) {
      open.push({
        userId,
        label: row.label,
        since: formatClock(work.openSince),
        dayLabel: formatDayLabel(brusselsDayKey(work.openSince)),
      });
    }
  }
  spans.sort((left, right) => {
    if (left.day !== right.day) return left.day < right.day ? -1 : 1;
    if (left.from !== right.from) return left.from < right.from ? -1 : 1;
    return left.label.localeCompare(right.label, "nl");
  });
  open.sort((left, right) => left.label.localeCompare(right.label, "nl"));
  const total = spans.reduce((sum, span) => sum + span.minutes, 0);
  return {
    spans,
    open,
    totalMinutes: spans.length > 0 ? total : null,
    totalLabel: spans.length > 0 ? formatMinutes(total) : null,
  };
}
