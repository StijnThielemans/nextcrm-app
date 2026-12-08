import { calendarDate } from "./dashboard-period";
import { dossierInProjectbox } from "./projectbox";
import type { PlanningGoogleBoardStatus } from "./planning-google-types";

/** Week calendars under Planning. Glass has no split in the data, so it stays on buitendienst. */
export const PLANNING_BOARDS = ["binnendienst", "buitendienst", "dienst-na-verkoop"] as const;

export type PlanningBoardId = (typeof PLANNING_BOARDS)[number];

export type PlanningKind = "chassis" | "glass" | "office" | "manual" | "service";

export const BOARD_TITLE: Record<PlanningBoardId, string> = {
  binnendienst: "Planning binnendienst",
  buitendienst: "Planning buitendienst",
  "dienst-na-verkoop": "Planning Dienst Na Verkoop",
};

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const JOB_ID = /^(chassis|glass|office|manual|service):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

type CalendarLocale = "nl" | "fr" | "en";

function calendarLocale(locale?: string): CalendarLocale {
  if (locale === "fr" || locale === "en") return locale;
  return "nl";
}

const WEEKDAYS: Record<CalendarLocale, readonly string[]> = {
  nl: ["zo", "ma", "di", "wo", "do", "vr", "za"],
  fr: ["di", "lu", "ma", "me", "je", "ve", "sa"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};
const WEEKDAYS_LONG: Record<CalendarLocale, readonly string[]> = {
  nl: ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"],
  fr: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
const MONTHS: Record<CalendarLocale, readonly string[]> = {
  nl: ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const MONTHS_LONG: Record<CalendarLocale, readonly string[]> = {
  nl: ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"],
  fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

/** Visible Outlook ruler. These minutes are display-only and are never written back. */
export const PLANNING_GRID_START = 6 * 60;
export const PLANNING_GRID_END = 19 * 60;
export const PLANNING_DAY_START = 8 * 60;
export const PLANNING_DAY_END = 16 * 60;
export const PLANNING_HOUR_PX = 48;

/** Narrowest side-by-side lane that still shows a dossier number. The day grows to fit the lanes. */
export const PLANNING_LANE_MIN_PX = 76;

export function boardForChassis(): PlanningBoardId {
  return "buitendienst";
}

/** Nothing on the project says glass belongs on another calendar. */
export function boardForGlass(): PlanningBoardId {
  return "buitendienst";
}

export function isIsoDay(value: string): boolean {
  const match = ISO_DAY.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function dateKey(value: Date | null | undefined): string | null {
  if (!value) return null;
  const iso = value.toISOString().slice(0, 10);
  return isIsoDay(iso) ? iso : null;
}

export function todayIso(now = new Date()): string {
  return calendarDate(now);
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function weekdayIndex(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Saturday and Sunday move to the next Monday. A weekday stays. */
export function firstWeekday(iso: string): string {
  const day = weekdayIndex(iso);
  if (day === 6) return addDays(iso, 2);
  if (day === 0) return addDays(iso, 1);
  return iso;
}

/**
 * Work-day span from the dropped day. Monday–Friday only.
 * Three days dropped on a Wednesday are Wednesday, Thursday and Friday.
 */
export function planSpan(dropDay: string, workDays: number): { start: string; end: string } {
  if (!isIsoDay(dropDay) || !Number.isInteger(workDays) || workDays < 1) {
    throw new Error("planningSpanInvalid");
  }
  let cursor = firstWeekday(dropDay);
  const start = cursor;
  for (let placed = 1; placed < workDays; placed += 1) {
    cursor = addDays(cursor, 1);
    const day = weekdayIndex(cursor);
    if (day === 6) cursor = addDays(cursor, 2);
    else if (day === 0) cursor = addDays(cursor, 1);
  }
  return { start, end: cursor };
}

export function spanDays(start: string, end: string): string[] {
  if (!isIsoDay(start) || !isIsoDay(end) || end < start) return [];
  const days: string[] = [];
  let cursor = start;
  while (cursor <= end && days.length < 366) {
    const day = weekdayIndex(cursor);
    if (day !== 0 && day !== 6) days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

/** A person dropped on one day fills every scheduled day of that job. A truck stays on the dropped day. Days already taken are skipped. */
export function crewDropDays(input: {
  span: readonly string[];
  day: string;
  kind: "person" | "truck";
  taken: readonly string[];
}): string[] {
  if (!input.span.includes(input.day)) return [];
  const targets = input.kind === "person" ? input.span : [input.day];
  const taken = new Set(input.taken);
  return targets.filter((day) => !taken.has(day));
}

export function mondayOf(iso: string): string {
  const day = weekdayIndex(iso);
  const delta = day === 0 ? -6 : 1 - day;
  return addDays(iso, delta);
}

export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export function weekFromParam(value: string | undefined, today = todayIso()): string {
  if (value && isIsoDay(value)) return mondayOf(value);
  return mondayOf(today);
}

export const PLANNING_VIEWS = ["day", "workweek", "week", "month"] as const;

export type PlanningView = (typeof PLANNING_VIEWS)[number];

export function planningViewFromParam(value: string | undefined): PlanningView {
  if (value === "day" || value === "workweek" || value === "week" || value === "month") return value;
  return "week";
}

/** Monday–Friday of the week that starts on `monday`. */
export function workWeekDays(monday: string): string[] {
  return weekDays(monday).filter((iso) => {
    const day = weekdayIndex(iso);
    return day !== 0 && day !== 6;
  });
}

export function firstOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function lastOfMonth(iso: string): string {
  const [year, month] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${iso.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

export function addMonths(iso: string, count: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + count, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const clamped = Math.min(day, last);
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), clamped)).toISOString().slice(0, 10);
}

/** First Monday that still falls inside the month of `iso`. */
export function firstMondayOfMonth(iso: string): string {
  const first = firstOfMonth(iso);
  const day = weekdayIndex(first);
  if (day === 1) return first;
  const delta = day === 0 ? 1 : 8 - day;
  return addDays(first, delta);
}

/**
 * Monday-start cells for the month of `iso`, including the leading and trailing
 * days a month grid shows. Display only: planning spans stay on weekdays.
 */
export function monthGridDays(iso: string): string[] {
  const start = mondayOf(firstOfMonth(iso));
  const end = addDays(mondayOf(lastOfMonth(iso)), 6);
  const days: string[] = [];
  let cursor = start;
  while (cursor <= end && days.length < 42) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function formatDayParts(iso: string, locale?: string): { weekday: string; day: string; month: string; year: string } {
  const language = calendarLocale(locale);
  const month = Number(iso.slice(5, 7));
  return {
    weekday: WEEKDAYS[language][weekdayIndex(iso)] ?? "",
    day: String(Number(iso.slice(8, 10))),
    month: MONTHS[language][month - 1] ?? "",
    year: iso.slice(0, 4),
  };
}

export function formatDayLong(iso: string, locale?: string): { weekday: string; day: string; month: string; year: string } {
  const language = calendarLocale(locale);
  const month = Number(iso.slice(5, 7));
  return {
    weekday: WEEKDAYS_LONG[language][weekdayIndex(iso)] ?? "",
    day: String(Number(iso.slice(8, 10))),
    month: MONTHS_LONG[language][month - 1] ?? "",
    year: iso.slice(0, 4),
  };
}

function formatRangeTitle(startIso: string, endIso: string, locale?: string): string {
  const start = formatDayLong(startIso, locale);
  const end = formatDayLong(endIso, locale);
  if (start.month === end.month && start.year === end.year) {
    return `${start.day} - ${end.day} ${start.month} ${start.year}`;
  }
  if (start.year === end.year) {
    return `${start.day} ${start.month} - ${end.day} ${end.month} ${start.year}`;
  }
  return `${start.day} ${start.month} ${start.year} - ${end.day} ${end.month} ${end.year}`;
}

/** Outlook range, for example "23 - 29 november 2026". */
export function formatWeekTitle(monday: string, locale?: string): string {
  return formatRangeTitle(monday, addDays(monday, 6), locale);
}

/** Monday–Friday of that week, for example "23 - 27 november 2026". */
export function formatWorkWeekTitle(monday: string, locale?: string): string {
  return formatRangeTitle(monday, addDays(monday, 4), locale);
}

export function formatMonthTitle(iso: string, locale?: string): string {
  const day = formatDayLong(firstOfMonth(iso), locale);
  return `${day.month} ${day.year}`;
}

export function formatOutlookDayTitle(iso: string, locale?: string): string {
  const day = formatDayLong(iso, locale);
  return `${day.day} ${day.month} ${day.year}`;
}

export function formatPlanningClock(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${hour}:${String(minute).padStart(2, "0")}`;
}

export function planningGridPx(): number {
  return ((PLANNING_GRID_END - PLANNING_GRID_START) / 60) * PLANNING_HOUR_PX;
}

/** Pointer position inside the 06:00–19:00 column, snapped to 30 minutes. */
export function planningDropMinutes(ratio: number): number {
  const clamped = Math.min(1, Math.max(0, ratio));
  const raw = PLANNING_GRID_START + clamped * (PLANNING_GRID_END - PLANNING_GRID_START);
  const snapped = Math.round(raw / 30) * 30;
  return Math.min(PLANNING_GRID_END - 30, Math.max(PLANNING_GRID_START, snapped));
}

/** Keeps the appointment's length when it is dropped on a new hour. */
export function planningClockFromDrop(
  startMinutes: number,
  previousStart: number | null | undefined,
  previousEnd: number | null | undefined,
): { startMinutes: number; endMinutes: number } | null {
  const from = previousStart ?? PLANNING_DAY_START;
  const to = previousEnd ?? PLANNING_DAY_END;
  const duration = Math.max(30, to - from);
  const endMinutes = Math.min(PLANNING_GRID_END, startMinutes + duration);
  if (startMinutes < PLANNING_GRID_START || endMinutes <= startMinutes || endMinutes > PLANNING_GRID_END) return null;
  return { startMinutes, endMinutes };
}

/** Value for an input type="time". Hours are padded. */
export function formatPlanningClockInput(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const CLOCK = /^(\d{1,2}):(\d{2})$/;

function clockMinutes(value: string): number | null {
  const match = CLOCK.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

/** A clock inside the visible day. The end is after the start. Nothing is invented. */
export function parsePlanningClock(start: string, end: string): { startMinutes: number; endMinutes: number } | null {
  const startMinutes = clockMinutes(start);
  const endMinutes = clockMinutes(end);
  if (startMinutes == null || endMinutes == null) return null;
  if (startMinutes < PLANNING_GRID_START || endMinutes > PLANNING_GRID_END || endMinutes <= startMinutes) return null;
  return { startMinutes, endMinutes };
}

/** The name already stored on the user. No stand-in when the account has none of these. */
export function planningColleagueName(person: {
  name?: string | null;
  accountName?: string | null;
  email?: string | null;
}): string | null {
  const name = person.name?.trim();
  if (name) return name;
  const account = person.accountName?.trim();
  if (account) return account;
  const email = person.email?.trim();
  return email || null;
}

/**
 * Where a job is drawn. Dates without a clock become 08:00–16:00 on screen only.
 * Nothing here is stored.
 */
export function planningDisplaySpan(clock?: {
  startMinutes?: number | null;
  endMinutes?: number | null;
  allDay?: boolean | null;
} | null): { start: number; end: number; allDay: boolean } {
  if (clock?.allDay) return { start: PLANNING_GRID_START, end: PLANNING_GRID_END, allDay: true };
  const start = clock?.startMinutes;
  const end = clock?.endMinutes;
  if (typeof start === "number" && typeof end === "number" && end > start) {
    const visibleStart = Math.max(PLANNING_GRID_START, Math.min(start, PLANNING_GRID_END - 15));
    const visibleEnd = Math.min(PLANNING_GRID_END, Math.max(end, visibleStart + 15));
    return { start: visibleStart, end: visibleEnd, allDay: false };
  }
  return { start: PLANNING_DAY_START, end: PLANNING_DAY_END, allDay: false };
}

export function planningPlace(place: string | null | undefined, address: string | null | undefined): string | null {
  const city = place?.trim();
  if (city) return city;
  const parts = (address ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  const last = parts[parts.length - 1] ?? "";
  if (parts.length >= 2 && /^[A-Za-z]{2}$/.test(last)) return parts[parts.length - 2] ?? null;
  return last;
}

export function planningBlockTitle(kind: PlanningKind, workDays: number, text: string | null): string {
  if (kind === "chassis") return workDays > 0 ? `Chassis · ${workDays} werkdagen` : "Chassis";
  if (kind === "glass") return workDays > 0 ? `Glas · ${workDays} werkdagen` : "Glas";
  const title = text?.trim();
  if (title) return title;
  if (kind === "office") return "Project";
  if (kind === "service") return text?.trim() || "Interventie";
  return "Afspraak";
}

/** Exact labels for a hand-added binnendienst appointment. Spelling and capitals stay as written. */
export const PLANNING_APPOINTMENT_CHOICES = [
  "definitieve opmeting",
  "Plaatsbezoek",
  "showroom overloop",
  "bespreking details",
  "geen afspraken",
  "kleurkeuzes vastleggen",
] as const;

export const PLANNING_FREE_TEXT_CHOICE = "vrije tekst";

/** A listed choice is stored as that label. Vrije tekst stores the typed text. Anything else is refused. */
export function resolvePlanningAppointment(
  choice: string,
  freeText: string,
): { ok: true; text: string } | { ok: false; reason: "missing" | "free" } {
  const picked = choice.trim();
  if ((PLANNING_APPOINTMENT_CHOICES as readonly string[]).includes(picked)) return { ok: true, text: picked };
  if (picked !== PLANNING_FREE_TEXT_CHOICE) return { ok: false, reason: "missing" };
  const text = freeText.trim();
  if (!text) return { ok: false, reason: "free" };
  return { ok: true, text };
}

export type DossierPlanningAppointment = {
  id: string;
  date: string;
  start: string;
  end: string;
  type: string;
  colleague: string | null;
  text: string;
};

/** A listed choice is the type. Anything else was stored as vrije tekst. */
export function planningAppointmentKind(text: string): { type: string; text: string } {
  const body = text.trim();
  if ((PLANNING_APPOINTMENT_CHOICES as readonly string[]).includes(body)) return { type: body, text: body };
  return { type: PLANNING_FREE_TEXT_CHOICE, text: body };
}

/** An appointment belongs on the offertedossier and on the project when either link is that dossier. */
export function planningItemOnDossier(
  item: { opportunityId: string | null; dossierId: string | null },
  dossierId: string,
): boolean {
  return item.opportunityId === dossierId || item.dossierId === dossierId;
}

/** A planned binnendienst appointment. Unscheduled rows stay off the dossier. */
export function dossierPlanningAppointment(row: {
  id: string;
  text: string;
  planStart: string | null;
  startMinutes?: number | null;
  endMinutes?: number | null;
  colleague: string | null;
}): DossierPlanningAppointment | null {
  if (!row.planStart || !/^\d{4}-\d{2}-\d{2}$/.test(row.planStart)) return null;
  const span = planningDisplaySpan({ startMinutes: row.startMinutes, endMinutes: row.endMinutes });
  const kind = planningAppointmentKind(row.text);
  const colleague = row.colleague?.trim() || null;
  return {
    id: row.id,
    date: row.planStart,
    start: formatPlanningClockInput(span.start),
    end: formatPlanningClockInput(span.end),
    type: kind.type,
    colleague,
    text: kind.text,
  };
}

export function sortDossierPlanningAppointments(rows: readonly DossierPlanningAppointment[]): DossierPlanningAppointment[] {
  return [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
}

export type OverlapLane = { id: string; column: number; columns: number };

/** Outlook overlap: jobs that share a clock range split the day into equal lanes. */
export function layoutOverlapLanes(items: readonly { id: string; start: number; end: number }[]): OverlapLane[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const placed: OverlapLane[] = [];
  let cluster: { id: string; end: number; column: number }[] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;

  const flush = () => {
    if (!cluster.length) return;
    const columns = cluster.reduce((max, item) => Math.max(max, item.column), 0) + 1;
    for (const item of cluster) placed.push({ id: item.id, column: item.column, columns });
    cluster = [];
    clusterEnd = Number.NEGATIVE_INFINITY;
  };

  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) flush();
    const used = new Set(cluster.filter((other) => other.end > item.start).map((other) => other.column));
    let column = 0;
    while (used.has(column)) column += 1;
    cluster.push({ id: item.id, end: item.end, column });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  flush();
  return placed;
}

export type PlanningBlockBox = {
  id: string;
  /** Fraction of the 06:00–19:00 grid, from the job's own clock. */
  top: number;
  height: number;
  /** Fraction of the day column. Overlaps share the hour side by side. */
  left: number;
  width: number;
  column: number;
  columns: number;
};

const GRID_SPAN = PLANNING_GRID_END - PLANNING_GRID_START;

/** How many side-by-side lanes a day needs. One when nothing overlaps. */
export function planningDayColumns(items: readonly { id: string; start: number; end: number }[]): number {
  return layoutOverlapLanes(items).reduce((max, lane) => Math.max(max, lane.columns), 1);
}

/**
 * Each job stays on its own start and end. Jobs that share a clock sit in
 * narrower lanes beside each other, not in rows that ignore the hour.
 */
export function layoutPlanningBlocks(items: readonly { id: string; start: number; end: number }[]): PlanningBlockBox[] {
  const lanes = new Map(layoutOverlapLanes(items).map((lane) => [lane.id, lane]));
  return items.map((item) => {
    const lane = lanes.get(item.id) ?? { id: item.id, column: 0, columns: 1 };
    const start = Math.min(Math.max(item.start, PLANNING_GRID_START), PLANNING_GRID_END - 15);
    const end = Math.min(Math.max(item.end, start + 15), PLANNING_GRID_END);
    return {
      id: item.id,
      top: (start - PLANNING_GRID_START) / GRID_SPAN,
      height: (end - start) / GRID_SPAN,
      left: lane.column / lane.columns,
      width: 1 / lane.columns,
      column: lane.column,
      columns: lane.columns,
    };
  });
}

export function positiveWorkDays(value: number | null | undefined): number | null {
  if (value == null || !Number.isInteger(value) || value <= 0) return null;
  return value;
}

export function parseJobId(value: string): { kind: PlanningKind; id: string } | null {
  const match = JOB_ID.exec(value.trim());
  if (!match) return null;
  return { kind: match[1].toLowerCase() as PlanningKind, id: match[2].toLowerCase() };
}

export function jobId(kind: PlanningKind, id: string): string {
  return `${kind}:${id}`;
}

export type ProjectPlanningInput = {
  id: string;
  projectNumber: string;
  customer: string | null;
  address: string | null;
  projectleidingAction: boolean | null;
  chassisWorkDays: number | null;
  glassWorkDays: number | null;
  chassisStart: string | null;
  chassisEnd: string | null;
  glassStart: string | null;
  glassEnd: string | null;
  officeStart: string | null;
  officeEnd: string | null;
  place?: string | null;
};

export type PlanningJobDraft = {
  id: string;
  kind: PlanningKind;
  board: PlanningBoardId;
  projectId: string | null;
  projectNumber: string | null;
  customer: string | null;
  address: string | null;
  text: string | null;
  workDays: number;
  /** City, when the dossier has one. The full address stays on `address`. */
  place: string | null;
  /** Optional real clock, in minutes from midnight. Null means the 08:00–16:00 display block. */
  startMinutes?: number | null;
  endMinutes?: number | null;
  allDay?: boolean;
  /** Set only when the appointment is linked to a real user. */
  assigneeId?: string | null;
  assigneeName?: string | null;
  /** Servicedossier behind a dienst-na-verkoop appointment. */
  dossierHref?: string | null;
  start: string | null;
  end: string | null;
  days: string[];
};

function placed(start: string | null, end: string | null): { start: string; end: string; days: string[] } | null {
  if (!start || !end) return null;
  const days = spanDays(start, end);
  if (!days.length) return null;
  return { start: days[0], end: days[days.length - 1], days };
}

function draft(
  partial: Omit<PlanningJobDraft, "start" | "end" | "days"> & { start: string | null; end: string | null },
): PlanningJobDraft {
  const span = placed(partial.start, partial.end);
  return {
    ...partial,
    start: span?.start ?? null,
    end: span?.end ?? null,
    days: span?.days ?? [],
  };
}

/** Chassis and glass are separate jobs. A projectbox dossier without those days is one binnendienst card. */
export function jobsFromProject(row: ProjectPlanningInput): PlanningJobDraft[] {
  const jobs: PlanningJobDraft[] = [];
  const chassis = positiveWorkDays(row.chassisWorkDays);
  const glass = positiveWorkDays(row.glassWorkDays);
  if (chassis) {
    jobs.push(draft({
      id: jobId("chassis", row.id),
      kind: "chassis",
      board: boardForChassis(),
      projectId: row.id,
      projectNumber: row.projectNumber,
      customer: row.customer,
      address: row.address,
      text: null,
      place: row.place?.trim() || null,
      workDays: chassis,
      start: row.chassisStart,
      end: row.chassisEnd,
    }));
  }
  if (glass) {
    jobs.push(draft({
      id: jobId("glass", row.id),
      kind: "glass",
      board: boardForGlass(),
      projectId: row.id,
      projectNumber: row.projectNumber,
      customer: row.customer,
      address: row.address,
      text: null,
      place: row.place?.trim() || null,
      workDays: glass,
      start: row.glassStart,
      end: row.glassEnd,
    }));
  }
  if (!chassis && !glass && dossierInProjectbox(row.projectleidingAction, row.projectNumber)) {
    jobs.push(draft({
      id: jobId("office", row.id),
      kind: "office",
      board: "binnendienst",
      projectId: row.id,
      projectNumber: row.projectNumber,
      customer: row.customer,
      address: row.address,
      text: null,
      place: row.place?.trim() || null,
      workDays: 1,
      start: row.officeStart,
      end: row.officeEnd,
    }));
  }
  return jobs;
}

/** The binnendienst card already exists for a projectbox dossier without chassis or glass days. */
export function officeJobOpen(row: {
  projectleidingAction: boolean | null;
  projectNumber: string | null;
  chassisWorkDays: number | null;
  glassWorkDays: number | null;
}): boolean {
  return !positiveWorkDays(row.chassisWorkDays)
    && !positiveWorkDays(row.glassWorkDays)
    && dossierInProjectbox(row.projectleidingAction, row.projectNumber);
}

export type WorkDaySpanUpdate = {
  chassisStart: string | null | undefined;
  chassisEnd: string | null | undefined;
  glassStart: string | null | undefined;
  glassEnd: string | null | undefined;
  clearOffice: boolean;
  chassisDays: "unchanged" | "clear" | string[];
  glassDays: "unchanged" | "clear" | string[];
};

/** Keeps a stored span in step with the work-day count. Empty days clear the span. */
export function workDaySpanUpdate(input: {
  chassis: number | null;
  glass: number | null;
  chassisStart: string | null;
  glassStart: string | null;
}): WorkDaySpanUpdate {
  const chassis = positiveWorkDays(input.chassis);
  const glass = positiveWorkDays(input.glass);
  const result: WorkDaySpanUpdate = {
    chassisStart: undefined,
    chassisEnd: undefined,
    glassStart: undefined,
    glassEnd: undefined,
    clearOffice: chassis != null || glass != null,
    chassisDays: "unchanged",
    glassDays: "unchanged",
  };
  if (!chassis) {
    result.chassisStart = null;
    result.chassisEnd = null;
    result.chassisDays = "clear";
  } else if (input.chassisStart && isIsoDay(input.chassisStart)) {
    const span = planSpan(input.chassisStart, chassis);
    result.chassisStart = span.start;
    result.chassisEnd = span.end;
    result.chassisDays = spanDays(span.start, span.end);
  }
  if (!glass) {
    result.glassStart = null;
    result.glassEnd = null;
    result.glassDays = "clear";
  } else if (input.glassStart && isIsoDay(input.glassStart)) {
    const span = planSpan(input.glassStart, glass);
    result.glassStart = span.start;
    result.glassEnd = span.end;
    result.glassDays = spanDays(span.start, span.end);
  }
  return result;
}

/** Fixed TILO palette. A job keeps one color; jobs that share a day do not share that color. */
export const PLANNING_PALETTE = [
  { id: "teal", background: "#b7ebe4", border: "#0c7c76", color: "#08332f" },
  { id: "clay", background: "#f8c9a4", border: "#c45c26", color: "#4a2410" },
  { id: "ink", background: "#b7d4f8", border: "#2c5e9e", color: "#14283f" },
  { id: "rose", background: "#f6b3c6", border: "#b4234e", color: "#4e1428" },
  { id: "moss", background: "#c5e39a", border: "#4e7c24", color: "#24380e" },
  { id: "lilac", background: "#d2c2f4", border: "#6946a8", color: "#2c1848" },
  { id: "sand", background: "#ffe56b", border: "#c2960a", color: "#3f3204" },
  { id: "stone", background: "#d7dee5", border: "#5c6b78", color: "#1e272e" },
] as const;

export type PlanningColor = {
  id: string;
  background: string;
  border: string;
  color: string;
};

/** One fixed color per user id. The same person keeps it on every appointment. */
export function userPlanningColor(userId: string): PlanningColor {
  const hue = hashKey(userId.trim()) % 360;
  return {
    id: `user-${userId.trim()}`,
    background: `hsl(${hue} 58% 80%)`,
    border: `hsl(${hue} 48% 34%)`,
    color: `hsl(${hue} 42% 16%)`,
  };
}

function hashKey(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function assignJobColors(jobs: readonly { id: string; days: readonly string[] }[]): Map<string, PlanningColor> {
  const sorted = [...jobs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const chosen = new Map<string, number>();
  const daySets = new Map(sorted.map((job) => [job.id, new Set(job.days)]));
  for (const job of sorted) {
    const preferred = hashKey(job.id) % PLANNING_PALETTE.length;
    let pick = preferred;
    for (let step = 0; step < PLANNING_PALETTE.length; step += 1) {
      const candidate = (preferred + step) % PLANNING_PALETTE.length;
      const clash = [...chosen.entries()].some(([otherId, color]) => {
        if (color !== candidate) return false;
        const otherDays = daySets.get(otherId);
        const mine = daySets.get(job.id);
        if (!otherDays || !mine || mine.size === 0 || otherDays.size === 0) return false;
        for (const day of mine) if (otherDays.has(day)) return true;
        return false;
      });
      if (!clash) {
        pick = candidate;
        break;
      }
    }
    chosen.set(job.id, pick);
  }
  return new Map([...chosen.entries()].map(([id, index]) => [id, PLANNING_PALETTE[index]]));
}

/** Al opgeslagen ploeg. Blijft zichtbaar, staat niet meer in de keuzelijst. */
const LEGACY_PLANNING_CREW = [
  { id: "albert-einstein", name: "Albert Einstein", image: "/planning/albert-einstein.jpg?v=4", kind: "person" },
  { id: "marie-curie", name: "Marie Curie", image: "/planning/marie-curie.jpg?v=4", kind: "person" },
  { id: "nelson-mandela", name: "Nelson Mandela", image: "/planning/nelson-mandela.jpg?v=4", kind: "person" },
  { id: "frida-kahlo", name: "Frida Kahlo", image: "/planning/frida-kahlo.jpg?v=4", kind: "person" },
  { id: "leonardo-da-vinci", name: "Leonardo da Vinci", image: "/planning/leonardo-da-vinci.jpg?v=4", kind: "person" },
  { id: "amelia-earhart", name: "Amelia Earhart", image: "/planning/amelia-earhart.jpg?v=4", kind: "person" },
  { id: "charlie-chaplin", name: "Charlie Chaplin", image: "/planning/charlie-chaplin.png?v=4", kind: "person" },
  { id: "audrey-hepburn", name: "Audrey Hepburn", image: "/planning/audrey-hepburn.jpg?v=4", kind: "person" },
  { id: "david-bowie", name: "David Bowie", image: "/planning/david-bowie.jpg?v=4", kind: "person" },
  { id: "serena-williams", name: "Serena Williams", image: "/planning/serena-williams.jpg?v=4", kind: "person" },
  { id: "bruce-lee", name: "Bruce Lee", image: "/planning/bruce-lee.jpg?v=4", kind: "person" },
  { id: "ada-lovelace", name: "Ada Lovelace", image: "/planning/ada-lovelace.jpg?v=4", kind: "person" },
] as const;

/** Plaatsers op het project en onderaan Planning buitendienst. De hoofden zijn een test. */
export const PLANNING_CREW = [
  { id: "micha", name: "MICHA", image: "/planning/hoofd-01.png", kind: "person" },
  { id: "yves-dn", name: "YVES DN", image: "/planning/hoofd-02.png", kind: "person" },
  { id: "glasploeg", name: "GLASPLOEG", image: "/planning/hoofd-03.png", kind: "person" },
  { id: "yves-vb", name: "YVES VB", image: "/planning/hoofd-04.png", kind: "person" },
  { id: "rafal", name: "RAFAL", image: "/planning/hoofd-05.png", kind: "person" },
  { id: "rafrol", name: "RAFROL", image: "/planning/hoofd-06.png", kind: "person" },
  { id: "davy", name: "DAVY", image: "/planning/hoofd-07.png", kind: "person" },
  { id: "ion-f", name: "ION F", image: "/planning/hoofd-08.png", kind: "person" },
  { id: "ion-g", name: "ION G", image: "/planning/hoofd-09.png", kind: "person" },
  { id: "ion-s", name: "ION S", image: "/planning/hoofd-10.png", kind: "person" },
  { id: "kristof-de-pauw", name: "KRISTOF DE PAUW", image: "/planning/hoofd-11.png", kind: "person" },
  { id: "niculai", name: "NICULAI", image: "/planning/hoofd-12.png", kind: "person" },
  { id: "vladi-c", name: "VLADI C", image: "/planning/hoofd-13.png", kind: "person" },
  { id: "vrachtwagen-1", name: "DAF", image: "/planning/vrachtwagen-1.svg?v=4", kind: "truck" },
  { id: "vrachtwagen-2", name: "VOLVO", image: "/planning/vrachtwagen-2.svg?v=4", kind: "truck" },
] as const;

export type PlanningCrewId = (typeof PLANNING_CREW)[number]["id"];

export function planningCrewById(id: string) {
  return PLANNING_CREW.find((person) => person.id === id) ?? LEGACY_PLANNING_CREW.find((person) => person.id === id) ?? null;
}

/** Placers who are not on a job that day. */
export function freePlacersForDay(
  day: string,
  assignments: readonly { resource: string; day: string }[],
) {
  const busy = new Set(assignments.filter((row) => row.day === day).map((row) => row.resource));
  return PLANNING_CREW.filter((person) => person.kind === "person" && !busy.has(person.id));
}

const TRUCK_ON_PLANNING = { DAF: "vrachtwagen-1", VOLVO: "vrachtwagen-2" } as const;

/** The truck chosen on the project, on each scheduled chassis day, unless that figure is already there. */
export function projectTruckFigures(input: {
  jobs: readonly { id: string; kind: string; projectId: string | null; days: readonly string[] }[];
  assignments: readonly { resource: string; day: string; jobId: string }[];
  truckByProject: Readonly<Record<string, "DAF" | "VOLVO" | null | undefined>>;
}): { id: string; resource: string; day: string; jobId: string }[] {
  const have = new Set(input.assignments.map((row) => `${row.jobId}|${row.day}|${row.resource}`));
  const extra: { id: string; resource: string; day: string; jobId: string }[] = [];
  for (const job of input.jobs) {
    if (job.kind !== "chassis" || !job.projectId) continue;
    const truck = input.truckByProject[job.projectId];
    if (truck !== "DAF" && truck !== "VOLVO") continue;
    const resource = TRUCK_ON_PLANNING[truck];
    for (const day of job.days) {
      if (have.has(`${job.id}|${day}|${resource}`)) continue;
      extra.push({ id: `project-truck:${job.projectId}:${day}`, resource, day, jobId: job.id });
    }
  }
  return extra;
}

export type PlanningJobView = PlanningJobDraft & { color: PlanningColor };

export type PlanningAssignmentView = {
  id: string;
  resource: string;
  day: string;
  jobId: string;
};

export type { PlanningGoogleBoardStatus } from "./planning-google-types";

export type PlanningColleague = {
  id: string;
  name: string;
  color: PlanningColor;
};

export type PlanningBoardView = {
  board: PlanningBoardId;
  view: PlanningView;
  weekStart: string;
  today: string;
  days: string[];
  jobs: PlanningJobView[];
  assignments: PlanningAssignmentView[];
  colleagues: PlanningColleague[];
  google: PlanningGoogleBoardStatus;
  /** Set on the waitlist page. Null on the existing planning calendars. */
  serviceQueue?: ServiceQueueCard[] | null;
  basePath?: string;
};

export type ServiceQueueCard = {
  id: string;
  dossierId: string;
  customer: string;
  projectNumber: string | null;
  city: string | null;
  assignment: string;
  durationMinutes: number;
  priority: string;
  waitingSince: string;
  region?: string | null;
  reserveOn?: string | null;
};

export type PlanningLinkHit = {
  kind: "project" | "quote";
  id: string;
  title: string;
  subtitle: string | null;
};
