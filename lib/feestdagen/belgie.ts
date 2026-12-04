export type Feestdag = {
  day: string;
  name: string;
};

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addIsoDays(day: string, count: number): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date + count)).toISOString().slice(0, 10);
}

/** Paaszondag, Gregoriaans (Meeus/Jones/Butcher). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(year, month, day);
}

/** De tien wettelijke feestdagen in België. */
export function belgianHolidays(year: number): Feestdag[] {
  const easter = easterSunday(year);
  return [
    { day: iso(year, 1, 1), name: "Nieuwjaar" },
    { day: addIsoDays(easter, 1), name: "Paasmaandag" },
    { day: iso(year, 5, 1), name: "Dag van de Arbeid" },
    { day: addIsoDays(easter, 39), name: "Onze-Lieve-Heer-Hemelvaart" },
    { day: addIsoDays(easter, 50), name: "Pinkstermaandag" },
    { day: iso(year, 7, 21), name: "Nationale feestdag" },
    { day: iso(year, 8, 15), name: "Onze-Lieve-Vrouw-Hemelvaart" },
    { day: iso(year, 11, 1), name: "Allerheiligen" },
    { day: iso(year, 11, 11), name: "Wapenstilstand" },
    { day: iso(year, 12, 25), name: "Kerstmis" },
  ].sort((left, right) => left.day.localeCompare(right.day));
}

export function holidaysOnDays(days: readonly string[]): Feestdag[] {
  const known = new Map<string, Feestdag>();
  const seenYears: number[] = [];
  for (const day of days) {
    const year = Number(day.slice(0, 4));
    if (!Number.isInteger(year) || seenYears.indexOf(year) >= 0) continue;
    seenYears.push(year);
    for (const item of belgianHolidays(year)) known.set(item.day, item);
  }
  const found: Feestdag[] = [];
  for (const day of days) {
    const item = known.get(day);
    if (item) found.push(item);
  }
  return found;
}

export function holidayName(day: string): string | null {
  return holidaysOnDays([day])[0]?.name ?? null;
}

export function holidayLabel(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("nl-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, date, 12)));
}
