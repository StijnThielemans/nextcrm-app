import type { PunchKind, PunchSource } from "@/lib/uren/types";

/**
 * Datafox HTTP API level 1, de aanpak van
 * https://github.com/christiankohrn/opentakt-zeit
 * (docs/datafox-masteriv.md, backend/app/datafox.py, backend/app/routers/terminals.py).
 *
 * De klok op de werf stuurt df_api=1. Gsm en computer stempelen op de pagina.
 * De zone is Europe/Brussels, de vestiging van Thielemans. Berlijn staat in
 * Opentakt; het uurverschil met Brussel is hetzelfde.
 */
export const ZONE = "Europe/Brussels";

const KIND_ALIASES: Record<string, PunchKind> = {
  "1": "in",
  k: "in",
  in: "in",
  kommen: "in",
  f1: "in",
  "2": "out",
  g: "out",
  out: "out",
  gehen: "out",
  f2: "out",
  "3": "break_start",
  p: "break_start",
  pause: "break_start",
  pausebeginn: "break_start",
  pause_beginn: "break_start",
  break_start: "break_start",
  f3: "break_start",
  "4": "break_end",
  pauseende: "break_end",
  pause_ende: "break_end",
  break_end: "break_end",
  f4: "break_end",
};

/** BSS-tabel Stempelung: 0 = komen, 1 = gaan. Dat is niet dezelfde fn als HTTP. */
const STEMPELUNG_KENNZEICHEN: Record<string, PunchKind> = {
  "0": "in",
  "1": "out",
};

const HTTP_KIND_FIELDS = ["fn", "kind", "status", "aktion", "function", "taste", "kennung"];

const BADGE_FIELDS = [
  "badge",
  "karte",
  "transponder",
  "ausweis",
  "ausweis_nr",
  "ausweisnr",
  "card",
  "cardno",
  "rfid",
  "chip",
];

const TIME_FIELDS = ["timestamp", "datum/zeit", "datumzeit", "datum", "time", "dt", "datetime", "zeit"];

function normKey(key: string): string {
  return key.toLowerCase().replace(/-/g, "_");
}

/** Zelfde vergelijking als Opentakt: spaties en leestekens weg, decimaal en hex gelijk. */
export function normalizeBadge(value: string): Set<string> {
  const raw = (value || "").trim().replace(/[\s:-]/g, "");
  if (!raw) return new Set();
  const keys = new Set<string>([raw, raw.toLowerCase(), raw.toUpperCase(), raw.replace(/^0+/, "") || "0"]);
  for (const base of [10, 16] as const) {
    if (!/^[0-9a-f]+$/i.test(raw)) continue;
    if (base === 10 && /[a-f]/i.test(raw)) continue;
    const n = Number.parseInt(raw, base);
    if (!Number.isSafeInteger(n) || n < 0) continue;
    keys.add(String(n));
    keys.add(n.toString(16).toUpperCase());
    keys.add(n.toString(16).toLowerCase());
  }
  keys.delete("");
  return keys;
}

export function badgesMatch(left: string, right: string): boolean {
  const a = normalizeBadge(left);
  const b = normalizeBadge(right);
  if (a.size === 0 || b.size === 0) return false;
  for (const key of a) if (b.has(key)) return true;
  return false;
}

export function col(params: Record<string, string>, ...names: string[]): string {
  const lower = new Map<string, string>();
  for (const [key, value] of Object.entries(params)) {
    const trimmed = String(value ?? "").trim();
    if (!trimmed) continue;
    const norm = normKey(key.trim());
    if (!lower.has(norm)) lower.set(norm, trimmed);
  }
  for (const name of names) {
    const key = normKey(name);
    const direct = lower.get(key);
    if (direct) return direct;
    const prefixed = lower.get(`df_col_${key}`);
    if (prefixed) return prefixed;
  }
  return "";
}

export function flattenParams(params: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    const k = key.trim();
    const v = value == null ? "" : String(value);
    out[k] = v;
    if (k.toLowerCase().startsWith("df_col_")) out[k.slice(7)] = v;
  }
  return out;
}

function tableName(params: Record<string, string>): string {
  return (params.df_table || params.table || "").trim().toLowerCase();
}

export function parseKind(params: Record<string, string>): PunchKind | null {
  const table = tableName(params);
  const kz = col(params, "kennzeichen", "kz");
  const httpRaw = col(params, ...HTTP_KIND_FIELDS);
  if (table === "stempelung" || (kz && !httpRaw)) {
    if (!kz) return null;
    return STEMPELUNG_KENNZEICHEN[kz.trim().toLowerCase()] ?? null;
  }
  const key = httpRaw.trim().toLowerCase().replace(/ /g, "").replace(/-/g, "_");
  return KIND_ALIASES[key] ?? null;
}

export function parseBadge(params: Record<string, string>): string {
  return col(params, ...BADGE_FIELDS);
}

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

/** Lokale kloktijd van het toestel, zonder zone, naar UTC. */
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

export function parseTimestamp(params: Record<string, string>): Date | null {
  const raw = col(params, ...TIME_FIELDS);
  if (!raw) return null;
  const text = raw.replace(" ", "T");
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(text)) {
    const dated = new Date(text);
    return Number.isNaN(dated.getTime()) ? null : dated;
  }
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/.exec(text);
  if (!match) return null;
  return utcFromZoned(match[1], match[2]);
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

/**
 * Venster rond een stempel, zoals punches_around in Opentakt:
 * van de lokale dag min twee tot het begin van de lokale dag plus twee.
 */
export function punchesWindow(at: Date): { start: Date; end: Date } {
  const day = brusselsDayKey(at);
  return {
    start: brusselsDayStart(addCalendarDays(day, -2)),
    end: brusselsDayStart(addCalendarDays(day, 2)),
  };
}

/** Toesteltijd telt, binnen vijf minuten in de toekomst en 72 uur in het verleden. */
export function bookingTime(deviceTime: Date | null, now: Date): Date {
  if (!deviceTime) return now;
  if (deviceTime.getTime() > now.getTime() + 5 * 60_000) return now;
  if (deviceTime.getTime() < now.getTime() - 72 * 60 * 60_000) return now;
  return deviceTime;
}

export function formatDatafoxTime(at: Date): string {
  const parts = brusselsParts(at);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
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

/** Percent-encoding zoals urllib.parse.quote, komma en backslash blijven staan. */
export function quoteDatafox(value: string): string {
  let out = "";
  for (const ch of value) {
    if (ch === "," || ch === "\\" || /[A-Za-z0-9\-_.~]/.test(ch)) {
      out += ch;
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code > 255) {
      out += "%3F";
      continue;
    }
    out += `%${code.toString(16).toUpperCase().padStart(2, "0")}`;
  }
  return out;
}

export function ackBody(extra?: Record<string, string>, now = new Date()): string {
  const parts = ["df_api=1"];
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (value === "") continue;
    parts.push(`${key}=${quoteDatafox(value)}`);
  }
  if (!extra || !Object.prototype.hasOwnProperty.call(extra, "df_time")) {
    parts.push(`df_time=${quoteDatafox(formatDatafoxTime(now))}`);
  }
  return parts.join("&");
}

export function sourceFromUserAgent(userAgent: string): Extract<PunchSource, "phone" | "desktop"> {
  return /Android|iPhone|iPod|iPad|Mobile|IEMobile|Opera Mini/i.test(userAgent) ? "phone" : "desktop";
}

export function personLabel(name: string | null, email: string): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  const local = email.split("@")[0]?.trim();
  return local || email;
}

/** Eén regel voor het scherm van de klok. Een komma breekt df_msg. */
export function terminalLine(text: string): string {
  return text.replace(/[,\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 24);
}

export function terminalEventId(params: Record<string, string>, badge: string, kind: PunchKind, deviceTime: Date | null): string {
  const raw = (params.df_id || params.id || "").trim();
  if (raw) return `df-${raw}`.slice(0, 64);
  if (deviceTime) return `df-${badge}-${kind}-${deviceTime.toISOString()}`.slice(0, 64);
  return `df-${crypto.randomUUID()}`;
}
