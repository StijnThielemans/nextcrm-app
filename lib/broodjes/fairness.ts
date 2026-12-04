/**
 * Puur broodjesrad: kalender in Europe/Brussels, gewichten en een gewogen trekking.
 * Geen database, geen CRM. Ook bruikbaar in de browser.
 */

export const BROODJES_TIME_ZONE = "Europe/Brussels";

/** Hoeveel vrijdagen het rad terugkijkt. Daarna weegt iedereen even zwaar. */
export const BROODJES_MEMORY_WEEKS = 8;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const USER_KEY = /^user:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NAME_PATTERN = /^(?=.{1,40}$)[A-Za-zÀ-ÖØ-öø-ÿ](?:[A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]*[A-Za-zÀ-ÖØ-öø-ÿ.])?$/;

export type FridayPick = {
  friday: string;
  personKey: string;
};

/** Sleutel van een gebruiker. Het rad weegt daarop, niet op de getoonde naam. */
export function userPersonKey(userId: string): string {
  return `user:${userId}`;
}

/** Sleutel van een zelf toegevoegde naam. */
export function namePersonKey(name: string): string {
  return `name:${broodjesNameKey(name)}`;
}

export function isUserPersonKey(value: string): boolean {
  return USER_KEY.test(value);
}

export function normalizeSandwich(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 80);
}

export function normalizeBroodjesName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function broodjesNameKey(name: string): string {
  return name.toLocaleLowerCase("nl-BE");
}

/** Een gewone naam: letters, spaties, streepjes en apostrofen. Geen extra velden of tekens. */
export function isValidBroodjesName(name: string): boolean {
  return NAME_PATTERN.test(name);
}

export function addCalendarDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Kalenderdatum en weekdag (0 = zondag) in Europe/Brussels. */
export function brusselsCalendar(instant: Date): { iso: string; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BROODJES_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const iso = `${read("year")}-${read("month")}-${read("day")}`;
  const weekday = WEEKDAYS.indexOf(read("weekday") as (typeof WEEKDAYS)[number]);
  if (weekday < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new Error("Kon de Brusselse kalenderdatum niet bepalen.");
  }
  return { iso, weekday };
}

/**
 * Vrijdag van de kalenderweek waarin `instant` valt, als YYYY-MM-DD.
 * De week loopt van maandag tot en met zondag, in Europe/Brussels.
 */
export function fridayKey(instant: Date): string {
  const { iso, weekday } = brusselsCalendar(instant);
  const delta = weekday === 0 ? -2 : 5 - weekday;
  return addCalendarDays(iso, delta);
}

export function weeksBetween(earlierFriday: string, laterFriday: string): number {
  const [y1, m1, d1] = earlierFriday.split("-").map(Number);
  const [y2, m2, d2] = laterFriday.split("-").map(Number);
  const earlier = Date.UTC(y1, m1 - 1, d1);
  const later = Date.UTC(y2, m2 - 1, d2);
  return Math.round((later - earlier) / (7 * 24 * 60 * 60 * 1000));
}

export function formatFriday(iso: string, style: "long" | "short" = "long"): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error("Ongeldige datum.");
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const options: Intl.DateTimeFormatOptions =
    style === "long"
      ? { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : { timeZone: "UTC", day: "numeric", month: "long" };
  const formatted = new Intl.DateTimeFormat("nl-BE", options).format(date);
  return formatted.charAt(0).toLocaleUpperCase("nl-BE") + formatted.slice(1);
}

/**
 * Gewicht per aanwezige. Wie recent ging, weegt minder: het kwadraat van het
 * aantal weken sinds de laatste beurt, begrensd op BROODJES_MEMORY_WEEKS.
 * Nooit gegaan weegt even zwaar als iemand die al langer dan dat geheugen niet ging.
 * De vrijdag van vandaag telt niet mee, zodat opnieuw draaien die keuze vervangt.
 */
export function weightsFor(present: readonly string[], history: readonly FridayPick[], currentFriday: string): number[] {
  const past = history.filter((pick) => pick.friday < currentFriday);
  return present.map((personKey) => {
    const last = past.reduce<string | null>((latest, pick) => {
      if (pick.personKey !== personKey) return latest;
      if (latest == null || pick.friday > latest) return pick.friday;
      return latest;
    }, null);
    const weeksAgo = last == null ? BROODJES_MEMORY_WEEKS : weeksBetween(last, currentFriday);
    const gap = Math.min(BROODJES_MEMORY_WEEKS, Math.max(1, weeksAgo));
    return gap * gap;
  });
}

/** Gekozen sleutels in de volgorde van het rad. Onbekende sleutels vallen weg. */
export function rosterOrder(roster: readonly string[], selected: readonly string[]): string[] {
  const wanted = new Set(selected);
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const key of roster) {
    if (!wanted.has(key) || seen.has(key)) continue;
    seen.add(key);
    ordered.push(key);
  }
  return ordered;
}

export function pickWeighted(names: readonly string[], weights: readonly number[], random: () => number): string {
  if (names.length === 0 || names.length !== weights.length) {
    throw new Error("Het rad heeft niemand om te kiezen.");
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!(total > 0)) throw new Error("Het rad heeft geen gewicht.");
  let cursor = random() * total;
  for (let index = 0; index < names.length; index++) {
    cursor -= weights[index];
    if (cursor < 0) return names[index];
  }
  return names[names.length - 1];
}

/**
 * Hoek van het label, met de klok mee vanaf 12 uur.
 * Eén schijf heeft geen naad: de naam blijft bovenaan, onder de wijzer.
 */
export function wheelSegmentAngle(count: number, index: number): number {
  if (count < 1 || index < 0 || index >= count) throw new Error("Segment buiten het rad.");
  if (count === 1) return 0;
  return (index + 0.5) * (360 / count);
}

/**
 * Rotatie in graden rechtsom zodat het midden van het segment onder de wijzer
 * bovenaan valt. Telt minstens `turns` volle toeren vanaf `current`.
 */
export function wheelLandingRotation(current: number, count: number, index: number, turns = 5): number {
  const center = wheelSegmentAngle(count, index);
  const landing = (360 - center) % 360;
  const currentMod = ((current % 360) + 360) % 360;
  let delta = landing - currentMod;
  if (delta <= 0) delta += 360;
  return current + turns * 360 + delta;
}
