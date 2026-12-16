/** Calendar season for the TILO chrome. The clock is Europe/Brussels; there is no user switch. */

export const SEASON_TIME_ZONE = "Europe/Brussels";

export const SEASONS = ["christmas", "winter", "spring", "summer", "autumn"] as const;

export type Season = (typeof SEASONS)[number];

export type CalendarDate = {
  year: number;
  month: number;
  day: number;
};

/** Year, month and day in the given IANA zone. Month is 1–12. */
export function calendarDate(date: Date, timeZone: string = SEASON_TIME_ZONE): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);

  const value = (type: Intl.DateTimeFormatPartTypes) => {
    const part = parts.find((item) => item.type === type);
    if (!part) {
      throw new Error(`Missing ${type} for ${timeZone}`);
    }
    return Number(part.value);
  };

  return { year: value("year"), month: value("month"), day: value("day") };
}

/**
 * Christmas is 1 December through 6 January.
 * Winter is 7 January through the last day of February, including 29 February.
 * Spring is 1 March through 31 May.
 * Summer is 1 June through 31 August.
 * Autumn is 1 September through 30 November.
 */
export function getSeason(date: Date = new Date(), timeZone: string = SEASON_TIME_ZONE): Season {
  const { month, day } = calendarDate(date, timeZone);

  if (month === 12 || (month === 1 && day <= 6)) return "christmas";
  if (month <= 2) return "winter";
  if (month <= 5) return "spring";
  if (month <= 8) return "summer";
  return "autumn";
}
