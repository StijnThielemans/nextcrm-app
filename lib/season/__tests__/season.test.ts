import { calendarDate, getSeason } from "../season";

/** Brussels wall time as an absolute instant. The offset is the real one for that date. */
function brussels(isoWithOffset: string) {
  return new Date(isoWithOffset);
}

describe("seizoen op de kalender van Europa/Brussel", () => {
  it("geeft 16 december 2026 kerst", () => {
    expect(getSeason(brussels("2026-12-16T09:48:00+01:00"))).toBe("christmas");
  });

  it("geeft een winter-, lente-, zomer- en herfstdatum het juiste seizoen", () => {
    expect(getSeason(brussels("2027-02-15T12:00:00+01:00"))).toBe("winter");
    expect(getSeason(brussels("2026-04-15T12:00:00+02:00"))).toBe("spring");
    expect(getSeason(brussels("2026-07-15T12:00:00+02:00"))).toBe("summer");
    expect(getSeason(brussels("2026-10-15T12:00:00+02:00"))).toBe("autumn");
  });

  it("houdt de grenzen aan, inclusief 29 februari en de zomertijd", () => {
    expect(getSeason(brussels("2026-11-30T23:30:00+01:00"))).toBe("autumn");
    expect(getSeason(brussels("2026-12-01T00:30:00+01:00"))).toBe("christmas");
    expect(calendarDate(brussels("2026-12-01T00:30:00+01:00"))).toMatchObject({
      year: 2026,
      month: 12,
      day: 1,
    });

    expect(getSeason(brussels("2027-01-06T23:30:00+01:00"))).toBe("christmas");
    expect(getSeason(brussels("2027-01-07T00:30:00+01:00"))).toBe("winter");

    expect(getSeason(brussels("2026-02-28T23:30:00+01:00"))).toBe("winter");
    expect(getSeason(brussels("2028-02-29T12:00:00+01:00"))).toBe("winter");
    expect(getSeason(brussels("2026-03-01T00:30:00+01:00"))).toBe("spring");
    expect(getSeason(brussels("2028-03-01T00:30:00+01:00"))).toBe("spring");

    expect(getSeason(brussels("2026-05-31T23:30:00+02:00"))).toBe("spring");
    expect(getSeason(brussels("2026-06-01T00:30:00+02:00"))).toBe("summer");
    expect(getSeason(brussels("2026-08-31T23:30:00+02:00"))).toBe("summer");
    expect(getSeason(brussels("2026-09-01T00:30:00+02:00"))).toBe("autumn");
  });

  it("leest de Brusselse dag, niet de UTC-dag", () => {
    // 1 december 00:30 in Brussels is still 30 November in UTC.
    const instant = new Date("2026-11-30T23:30:00Z");
    expect(calendarDate(instant, "UTC")).toMatchObject({ month: 11, day: 30 });
    expect(getSeason(instant)).toBe("christmas");

    // 1 June 00:30 in Brussels (CEST, UTC+2) is still 31 May in UTC.
    expect(getSeason(new Date("2026-05-31T22:30:00Z"))).toBe("summer");
  });
});
