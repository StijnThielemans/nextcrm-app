import type { PunchSource } from "@/lib/uren/types";

/** Europe/Brussels, de vestiging van Thielemans. */
export const ZONE = "Europe/Brussels";

type BrusselsParts = {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
};

export function brusselsParts(at: Date): BrusselsParts {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(at).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour === "24" ? "00" : parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

/** Minuten die Brussel voorloopt op UTC op dit ogenblik. */
export function zoneOffsetMinutes(at: Date, zone = ZONE): number {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(at).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  const hour = parts.hour === "24" ? 0 : Number(parts.hour);
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    hour,
    Number(parts.minute),
    Number(parts.second),
  );
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** Lokale kloktijd zonder zone, naar UTC. */
export function utcFromZoned(day: string, hms: string, zone = ZONE): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const clock = /^(\d{2}):(\d{2}):(\d{2})$/.exec(hms);
  if (!match || !clock) return null;
  const utcGuess = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(clock[1]),
    Number(clock[2]),
    Number(clock[3]),
  );
  const offset = zoneOffsetMinutes(new Date(utcGuess), zone);
  const utc = utcGuess - offset * 60_000;
  const offsetAt = zoneOffsetMinutes(new Date(utc), zone);
  return new Date(utcGuess - offsetAt * 60_000);
}

export function brusselsDayKey(at: Date): string {
  const parts = brusselsParts(at);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function addCalendarDays(day: string, days: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date + days));
  return utc.toISOString().slice(0, 10);
}

export function brusselsDayStart(day: string): Date {
  const start = utcFromZoned(day, "00:00:00");
  if (!start) throw new Error(`ongeldige dag ${day}`);
  return start;
}

/** Van de lokale dag min twee tot het begin van de lokale dag plus twee. */
export function punchesWindow(at: Date): { start: Date; end: Date } {
  const day = brusselsDayKey(at);
  return {
    start: brusselsDayStart(addCalendarDays(day, -2)),
    end: brusselsDayStart(addCalendarDays(day, 2)),
  };
}

/** Een meegestuurde tijd telt alleen binnen vijf minuten in de toekomst en 72 uur terug. */
export function bookingTime(deviceTime: Date | null, now: Date): Date {
  if (!deviceTime) return now;
  if (deviceTime.getTime() > now.getTime() + 5 * 60_000) return now;
  if (deviceTime.getTime() < now.getTime() - 72 * 60 * 60_000) return now;
  return deviceTime;
}

export function formatClock(at: Date): string {
  const parts = brusselsParts(at);
  return `${parts.hour}:${parts.minute}`;
}

export function formatDayLabel(day: string): string {
  const start = brusselsDayStart(day);
  return new Intl.DateTimeFormat("nl-BE", {
    timeZone: ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(start);
}

export function sourceFromUserAgent(userAgent: string): PunchSource {
  return /Android|iPhone|iPod|iPad|Mobile|IEMobile|Opera Mini/i.test(userAgent) ? "phone" : "desktop";
}

export function personLabel(name: string | null, email: string): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  const local = email.split("@")[0]?.trim();
  return local || email;
}
