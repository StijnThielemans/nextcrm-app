import { PLANNING_GRID_END, PLANNING_GRID_START } from "@/lib/sales/planning";
import { ServiceError } from "./errors";
import {
  isServiceOrigin,
  isServicePriority,
  isServiceStatus,
  isServiceWarranty,
  type ServiceOrigin,
  type ServicePlanStatus,
  type ServicePriority,
  type ServiceStatus,
  type ServiceWarranty,
} from "./labels";

const CLOSED = new Set<ServiceStatus>(["AFGEROND", "GESLOTEN"]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isOpenStatus(status: ServiceStatus): boolean {
  return !CLOSED.has(status);
}

/** Gewonnen keeps the execution project open. Only Verloren is closed in the service picker. */
export function executionProjectClosed(status: string | null | undefined): boolean {
  return status === "VERLOREN";
}

export function brusselsToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(now);
}

export function requireDay(value: string): string {
  if (!DAY.test(value)) throw new ServiceError("invalidDate");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new ServiceError("invalidDate");
  }
  return value;
}

export function optionalDay(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  return requireDay(text);
}

/** Klant en project horen bij elkaar. Een project zonder die klant wordt geweigerd. */
export function projectBelongsToCustomer(projectAccountId: string | null | undefined, customerId: string): boolean {
  return Boolean(customerId) && projectAccountId === customerId;
}

export function assertProjectCustomer(projectAccountId: string | null | undefined, customerId: string) {
  if (!projectBelongsToCustomer(projectAccountId, customerId)) throw new ServiceError("projectMismatch");
}

export function normalizeContact(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Belgian numbers with or without +32 or a leading 0 compare as the same contact. */
export function nationalPhone(value: string): string {
  let digits = phoneDigits(value);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("32") && digits.length >= 10) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

/** Zelfde telefoon of e-mail is een suggestie, geen nieuwe klant. */
export function sameCustomerContact(
  candidate: { email?: string | null; phone?: string | null; mobile?: string | null },
  typed: { email?: string | null; phone?: string | null },
): boolean {
  const email = normalizeContact(typed.email ?? "");
  if (email && email.includes("@") && normalizeContact(candidate.email ?? "") === email) return true;
  const digits = nationalPhone(typed.phone ?? "");
  if (digits.length < 8) return false;
  const known = [candidate.phone, candidate.mobile].map((item) => nationalPhone(item ?? ""));
  return known.some((item) => item.length >= 8 && item === digits);
}

function squash(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Sleutel van één goedkeuring. Opnieuw indienen met dezelfde sleutel maakt geen tweede interventie. */
export function approvalKey(input: {
  assignment: string;
  durationMinutes: number;
  street: string;
  postalCode: string;
  city: string;
}): string {
  return [
    squash(input.assignment),
    String(input.durationMinutes),
    squash(input.street),
    squash(input.postalCode),
    squash(input.city),
  ].join("|");
}

export function approvalDecision(existingId: string | null): { create: boolean; id: string | null } {
  if (existingId) return { create: false, id: existingId };
  return { create: true, id: null };
}

export function statusAfterApproval(current: ServiceStatus): ServiceStatus {
  if (current === "TE_BEOORDELEN" || current === "IN_BEHANDELING") return "WACHT_OP_PLANNING";
  return current;
}

export function statusAfterSchedule(current: ServiceStatus): ServiceStatus {
  if (current === "AFGEROND" || current === "GESLOTEN") return current;
  return "GEPLAND";
}

export function statusAfterReturn(current: ServiceStatus, stillPlanned: boolean): ServiceStatus {
  if (current === "AFGEROND" || current === "GESLOTEN") return current;
  if (stillPlanned) return "GEPLAND";
  return "WACHT_OP_PLANNING";
}

/** Het tijdslot moet in de zichtbare planningdag passen. Anders blijft de kaart op de wachtlijst. */
export function scheduleWindow(startMinutes: number, durationMinutes: number): { start: number; end: number } | null {
  if (!Number.isInteger(startMinutes) || !Number.isInteger(durationMinutes)) return null;
  if (durationMinutes < 15 || durationMinutes > 12 * 60) return null;
  if (startMinutes < PLANNING_GRID_START) return null;
  const end = startMinutes + durationMinutes;
  if (end > PLANNING_GRID_END) return null;
  return { start: startMinutes, end };
}

/** De kaart verlaat de wachtlijst pas nadat het opslaan gelukt is. */
export function queueAfterSchedule<T extends { id: string }>(saved: boolean, id: string, queue: readonly T[]): T[] {
  if (!saved) return [...queue];
  return queue.filter((card) => card.id !== id);
}

export type ServiceListSort = {
  status: ServiceStatus;
  reportedAt: string;
};

export function sortOpenFirst<T extends ServiceListSort>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const openA = isOpenStatus(a.status) ? 0 : 1;
    const openB = isOpenStatus(b.status) ? 0 : 1;
    if (openA !== openB) return openA - openB;
    return b.reportedAt.localeCompare(a.reportedAt);
  });
}

export function openCount<T extends { status: ServiceStatus }>(rows: readonly T[]): number {
  return rows.filter((row) => isOpenStatus(row.status)).length;
}

export type VisitStamp = {
  day: string | null;
  startMinutes: number | null;
  status: ServicePlanStatus;
};

/** Eerstvolgende geplande afspraak. Opvolgdatum blijft een ander veld. */
export function plannedAppointment(visits: readonly VisitStamp[], today = brusselsToday()): string | null {
  const planned = visits.filter((visit) => visit.day && (visit.status === "GEPLAND" || visit.status === "IN_UITVOERING"));
  if (!planned.length) return null;
  const upcoming = planned
    .filter((visit) => (visit.day ?? "") >= today)
    .sort((a, b) => (a.day ?? "").localeCompare(b.day ?? "") || (a.startMinutes ?? 0) - (b.startMinutes ?? 0));
  const pick = upcoming[0] ?? [...planned].sort((a, b) => (b.day ?? "").localeCompare(a.day ?? ""))[0];
  if (!pick?.day) return null;
  const clock = typeof pick.startMinutes === "number" ? ` · ${formatClock(pick.startMinutes)}` : "";
  return `${formatBelgianDate(pick.day)}${clock}`;
}

export function formatClock(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${hour}:${String(minute).padStart(2, "0")}`;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return `${hours} u ${rest} min`;
  if (hours) return `${hours} u`;
  return `${rest} min`;
}

export function formatBelgianDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${Number(day)} ${["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"][Number(month) - 1]} ${year}`;
}

export function formatWaitingSince(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("nl-BE", {
    timeZone: "Europe/Brussels",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Positienummers die al op de werffoto's van het project staan. */
export function projectPositionChoices(photos: unknown): string[] {
  if (!Array.isArray(photos)) return [];
  const numbers = new Set<string>();
  for (const photo of photos) {
    if (!photo || typeof photo !== "object") continue;
    const annotations = (photo as { annotations?: unknown }).annotations;
    if (!Array.isArray(annotations)) continue;
    for (const note of annotations) {
      if (!note || typeof note !== "object") continue;
      const number = (note as { number?: unknown }).number;
      if (typeof number === "string" && number.trim()) numbers.add(number.trim());
    }
  }
  return Array.from(numbers).sort((a, b) => a.localeCompare(b, "nl", { numeric: true }));
}

export type DashboardBucket = "beoordelen" | "vandaag" | "telaat" | "wacht" | "vandaag-interventie";

export function matchesBucket(
  row: { status: ServiceStatus; followUpDate: string | null; waiting: boolean },
  bucket: DashboardBucket,
  today: string,
): boolean {
  if (bucket === "beoordelen") return row.status === "TE_BEOORDELEN";
  if (bucket === "wacht") return row.waiting || row.status === "WACHT_OP_PLANNING";
  if (bucket === "vandaag") return isOpenStatus(row.status) && row.followUpDate === today;
  if (bucket === "telaat") return isOpenStatus(row.status) && Boolean(row.followUpDate) && (row.followUpDate ?? "") < today;
  return false;
}

export function parseOrigin(value: string | undefined, fallback: ServiceOrigin = "PHONE"): ServiceOrigin {
  const raw = (value ?? "").trim().toUpperCase();
  if (raw === "EMAIL" || raw === "E-MAIL") return "EMAIL";
  if (raw === "SITE" || raw === "WERF") return "SITE";
  if (raw === "PHONE" || raw === "TELEFOON" || raw === "TELEFONISCH") return "PHONE";
  if (raw === "COLLEAGUE" || raw === "COLLEGA" || raw === "COLLEGAS") return "COLLEAGUE";
  if (raw === "WHATSAPP") return "WHATSAPP";
  if (raw === "PROJECT_LEADER" || raw === "PROJECTLEIDER") return "PROJECT_LEADER";
  if (value && isServiceOrigin(raw)) return raw;
  return fallback;
}

export function requireText(value: string | null | undefined, code: string, max = 2000): string {
  const text = value?.trim() ?? "";
  if (!text) throw new ServiceError(code);
  return text.slice(0, max);
}

export function optionalText(value: string | null | undefined, max = 4000): string | null {
  const text = value?.trim() ?? "";
  return text ? text.slice(0, max) : null;
}

export function parseStatus(value: string): ServiceStatus {
  if (!isServiceStatus(value)) throw new ServiceError("invalidStatus");
  return value;
}

export function parsePriority(value: string): ServicePriority {
  if (!isServicePriority(value)) throw new ServiceError("invalidPriority");
  return value;
}

export function parseWarranty(value: string): ServiceWarranty {
  if (!isServiceWarranty(value)) throw new ServiceError("invalidWarranty");
  return value;
}

export function interventionAddress(input: { street?: string | null; city?: string | null }): { street: string; city: string } {
  const street = input.street?.trim() ?? "";
  const city = input.city?.trim() ?? "";
  if (!street || !city) throw new ServiceError("addressRequired");
  return { street, city };
}
