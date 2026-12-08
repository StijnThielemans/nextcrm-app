import { holidayName } from "@/lib/feestdagen/belgie";
import { addCalendarDays, brusselsDayKey, brusselsDayStart, formatClock, formatDayLabel } from "@/lib/uren/protocol";
import type { Periode, PrestatieDag, PrestatiePersoon, PrestatieSpan, PunchKind, Regeling } from "@/lib/uren/types";

export type { Periode, PrestatieDag, PrestatiePersoon, PrestatieSpan, Regeling };

export const EMPTY_REGELING: Regeling = {
  mon: null,
  tue: null,
  wed: null,
  thu: null,
  fri: null,
  sat: null,
  sun: null,
};

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

type Point = { kind: PunchKind; at: Date };
type Span = { start: Date; end: Date };

export function parsePeriode(value: string | undefined): Periode {
  if (value === "week" || value === "maand" || value === "dag") return value;
  return "dag";
}

export function parseAnchor(value: string | undefined, today: string): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return today;
}

function weekdayKey(day: string): (typeof WEEKDAY_KEYS)[number] {
  const [year, month, date] = day.split("-").map(Number);
  return WEEKDAY_KEYS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()];
}

export function mondayOf(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const dow = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  const delta = dow === 0 ? -6 : 1 - dow;
  return addCalendarDays(day, delta);
}

export function lastOfMonth(day: string): string {
  const [year, month] = day.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${day.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

function addMonths(day: string, count: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + count, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(date, last))).toISOString().slice(0, 10);
}

export function periodeBounds(anchor: string, periode: Periode): { start: string; end: string; label: string } {
  if (periode === "week") {
    const start = mondayOf(anchor);
    const end = addCalendarDays(start, 6);
    return { start, end, label: `${formatDayLabel(start)} – ${formatDayLabel(end)}` };
  }
  if (periode === "maand") {
    const start = `${anchor.slice(0, 7)}-01`;
    const end = lastOfMonth(anchor);
    const label = new Intl.DateTimeFormat("nl-BE", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, 1, 12)),
    );
    return { start, end, label };
  }
  return { start: anchor, end: anchor, label: formatDayLabel(anchor) };
}

export function shiftAnchor(anchor: string, periode: Periode, direction: -1 | 1): string {
  if (periode === "week") return addCalendarDays(mondayOf(anchor), direction * 7);
  if (periode === "maand") return addMonths(`${anchor.slice(0, 7)}-01`, direction);
  return addCalendarDays(anchor, direction);
}

export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  let cursor = start;
  while (cursor <= end && days.length < 40) {
    days.push(cursor);
    cursor = addCalendarDays(cursor, 1);
  }
  return days;
}

/** Leeg is niet ingevuld. 7:30 en 7,5 zijn uren, geen verzonnen standaard. */
export function parseUrenInput(raw: string): number | null | "invalid" {
  const text = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!text) return null;
  const clock = /^(\d{1,2})[:u](\d{1,2})$/.exec(text);
  if (clock) {
    const hours = Number(clock[1]);
    const minutes = Number(clock[2]);
    if (hours > 24 || minutes > 59 || hours * 60 + minutes > 24 * 60) return "invalid";
    return hours * 60 + minutes;
  }
  const decimal = /^(\d{1,2})(?:[.,](\d))?$/.exec(text);
  if (!decimal) return "invalid";
  const hours = Number(decimal[1]);
  const fraction = decimal[2] ? Number(decimal[2]) / 10 : 0;
  const minutes = Math.round((hours + fraction) * 60);
  if (minutes > 24 * 60) return "invalid";
  return minutes;
}

export function formatUrenInput(minutes: number | null): string {
  if (minutes == null) return "";
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} u`;
  return `${hours} u ${rest}`;
}

function overlapMinutes(start: Date, end: Date, gaps: Span[]): number {
  let ms = end.getTime() - start.getTime();
  for (const gap of gaps) {
    const from = Math.max(gap.start.getTime(), start.getTime());
    const to = Math.min(gap.end.getTime(), end.getTime());
    if (to > from) ms -= to - from;
  }
  return Math.max(0, Math.round(ms / 60_000));
}

/** Gesloten in-uit, min de pauzes. Een open inklok krijgt geen einduur. */
export function closedWork(points: readonly Point[]): { spans: Span[]; breaks: Span[]; openSince: Date | null } {
  const sorted = [...points].sort((left, right) => left.at.getTime() - right.at.getTime());
  let working = false;
  let onBreak = false;
  let inAt: Date | null = null;
  let breakAt: Date | null = null;
  const spans: Span[] = [];
  const breaks: Span[] = [];
  for (const point of sorted) {
    if (point.kind === "in" && !working) {
      working = true;
      onBreak = false;
      inAt = point.at;
    } else if (point.kind === "break_start" && working && !onBreak) {
      onBreak = true;
      breakAt = point.at;
    } else if (point.kind === "break_end" && working && onBreak) {
      if (breakAt && point.at > breakAt) breaks.push({ start: breakAt, end: point.at });
      onBreak = false;
      breakAt = null;
    } else if (point.kind === "out" && working) {
      if (onBreak && breakAt && point.at > breakAt) breaks.push({ start: breakAt, end: point.at });
      if (inAt && point.at > inAt) spans.push({ start: inAt, end: point.at });
      working = false;
      onBreak = false;
      inAt = null;
      breakAt = null;
    }
  }
  return { spans, breaks, openSince: working ? inAt : null };
}

function addDayMinutes(
  target: Map<string, { minutes: number; spans: PrestatieSpan[] }>,
  span: Span,
  breaks: Span[],
) {
  let cursor = span.start;
  while (cursor < span.end) {
    const day = brusselsDayKey(cursor);
    const next = brusselsDayStart(addCalendarDays(day, 1));
    const sliceEnd = next < span.end ? next : span.end;
    const minutes = overlapMinutes(cursor, sliceEnd, breaks);
    if (minutes > 0) {
      const row = target.get(day) ?? { minutes: 0, spans: [] };
      row.minutes += minutes;
      row.spans.push({
        from: formatClock(cursor),
        to: formatClock(sliceEnd),
        minutes,
        minutesLabel: formatMinutes(minutes),
      });
      target.set(day, row);
    }
    cursor = sliceEnd;
  }
}

function expectedMinutes(day: string, regeling: Regeling, feestdag: string | null, vakantie: boolean): number | null {
  if (feestdag || vakantie) return null;
  return regeling[weekdayKey(day)];
}

export function buildPrestaties(input: {
  people: { id: string; label: string }[];
  punches: { userId: string; kind: PunchKind; at: Date }[];
  regeling: Regeling;
  vakantie: { userId: string; day: string }[];
  start: string;
  end: string;
  alwaysUserId?: string;
}): PrestatiePersoon[] {
  const days = eachDay(input.start, input.end);
  const vacation = new Set(input.vakantie.map((item) => `${item.userId}:${item.day}`));
  const rows: PrestatiePersoon[] = [];
  for (const person of input.people) {
    const own = input.punches.filter((punch) => punch.userId === person.id);
    const work = closedWork(own.map((punch) => ({ kind: punch.kind, at: punch.at })));
    const byDay = new Map<string, { minutes: number; spans: PrestatieSpan[] }>();
    for (const span of work.spans) addDayMinutes(byDay, span, work.breaks);
    const openDay = work.openSince ? brusselsDayKey(work.openSince) : null;
    const openLabel = work.openSince && openDay && openDay <= input.end ? formatClock(work.openSince) : null;
    const built: PrestatieDag[] = [];
    let total = 0;
    let worked = false;
    let regelingTotal = 0;
    let regelingFilled = false;
    for (const day of days) {
      const slot = byDay.get(day);
      const feestdag = holidayName(day);
      const isVacation = vacation.has(`${person.id}:${day}`);
      const regelingMinutes = expectedMinutes(day, input.regeling, feestdag, isVacation);
      const openSince = openDay === day && work.openSince ? formatClock(work.openSince) : null;
      if (regelingMinutes != null) {
        regelingFilled = true;
        regelingTotal += regelingMinutes;
      }
      if (!slot && !openSince && !isVacation && !feestdag) continue;
      if (slot) {
        worked = true;
        total += slot.minutes;
      }
      built.push({
        day,
        dayLabel: formatDayLabel(day),
        minutes: slot ? slot.minutes : null,
        minutesLabel: slot ? formatMinutes(slot.minutes) : null,
        spans: slot?.spans ?? [],
        openSince,
        feestdag,
        vakantie: isVacation,
        regelingMinutes,
        regelingLabel: regelingMinutes == null ? null : formatMinutes(regelingMinutes),
      });
    }
    if (built.length === 0 && !openLabel && person.id !== input.alwaysUserId) continue;
    rows.push({
      userId: person.id,
      label: person.label,
      days: built,
      totalMinutes: worked ? total : null,
      totalLabel: worked ? formatMinutes(total) : null,
      regelingMinutes: regelingFilled ? regelingTotal : null,
      regelingLabel: regelingFilled ? formatMinutes(regelingTotal) : null,
      openSince: openLabel,
    });
  }
  return rows;
}

/** Gesloten stukken en een open inklok. Een open inklok krijgt geen einduur en geen minuten. */
export function workedSpans(points: readonly { kind: PunchKind; at: Date }[]): {
  spans: Array<PrestatieSpan & { day: string; dayLabel: string }>;
  openSince: Date | null;
} {
  const work = closedWork(points);
  const byDay = new Map<string, { minutes: number; spans: PrestatieSpan[] }>();
  for (const span of work.spans) addDayMinutes(byDay, span, work.breaks);
  const spans: Array<PrestatieSpan & { day: string; dayLabel: string }> = [];
  for (const [day, row] of byDay) {
    for (const span of row.spans) spans.push({ ...span, day, dayLabel: formatDayLabel(day) });
  }
  spans.sort((left, right) => (left.day === right.day ? left.from.localeCompare(right.from) : left.day < right.day ? -1 : 1));
  return { spans, openSince: work.openSince };
}
