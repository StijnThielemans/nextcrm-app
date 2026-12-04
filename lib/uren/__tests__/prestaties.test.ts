import { brusselsDayStart } from "@/lib/uren/protocol";
import { buildPrestaties, closedWork, formatMinutes, parseUrenInput, periodeBounds } from "@/lib/uren/prestaties";
import { EMPTY_REGELING } from "@/lib/uren/prestaties";
import type { PunchKind, Regeling } from "@/lib/uren/types";

const DAY = "2026-07-01";

function at(day: string, clock: string): Date {
  const [hours, minutes] = clock.split(":").map(Number);
  return new Date(brusselsDayStart(day).getTime() + (hours * 60 + minutes) * 60_000);
}

function point(kind: PunchKind, clock: string, day = DAY) {
  return { kind, at: at(day, clock) };
}

const filled: Regeling = { mon: 480, tue: 480, wed: 480, thu: 480, fri: 480, sat: null, sun: null };

describe("urenprestaties", () => {
  it("telt een gesloten dag min de pauze, en laat een open klok open", () => {
    const closed = closedWork([
      point("in", "08:00"),
      point("break_start", "12:00"),
      point("break_end", "12:30"),
      point("out", "16:00"),
    ]);
    expect(closed.openSince).toBeNull();
    expect(closed.spans).toHaveLength(1);

    const open = closedWork([point("in", "08:15")]);
    expect(open.spans).toEqual([]);
    expect(open.openSince).toEqual(at(DAY, "08:15"));

    const ignored = closedWork([point("out", "09:00"), point("in", "10:00"), point("out", "12:00")]);
    expect(ignored.spans).toHaveLength(1);
    expect(ignored.spans[0].start).toEqual(at(DAY, "10:00"));
  });

  it("trekt een pauze af en verzint geen einde voor een open inklok", () => {
    const paused = buildPrestaties({
      people: [{ id: "a", label: "A" }],
      punches: [
        { userId: "a", kind: "in", at: at(DAY, "08:00") },
        { userId: "a", kind: "break_start", at: at(DAY, "12:00") },
        { userId: "a", kind: "break_end", at: at(DAY, "12:30") },
        { userId: "a", kind: "out", at: at(DAY, "16:00") },
      ],
      regeling: filled,
      vakantie: [],
      start: DAY,
      end: DAY,
    });
    expect(paused[0].totalLabel).toBe("7 u 30");
    expect(paused[0].days[0].regelingLabel).toBe("8 u");

    const openBreak = buildPrestaties({
      people: [{ id: "a", label: "A" }],
      punches: [
        { userId: "a", kind: "in", at: at(DAY, "08:00") },
        { userId: "a", kind: "break_start", at: at(DAY, "12:00") },
        { userId: "a", kind: "out", at: at(DAY, "16:00") },
      ],
      regeling: EMPTY_REGELING,
      vakantie: [],
      start: DAY,
      end: DAY,
    });
    expect(openBreak[0].totalLabel).toBe("4 u");

    const busy = buildPrestaties({
      people: [{ id: "a", label: "A" }],
      punches: [{ userId: "a", kind: "in", at: at(DAY, "08:15") }],
      regeling: EMPTY_REGELING,
      vakantie: [],
      start: DAY,
      end: DAY,
    });
    expect(busy[0].totalLabel).toBeNull();
    expect(busy[0].days[0].openSince).toBe("08:15");
    expect(busy[0].days[0].minutesLabel).toBeNull();
  });

  it("splitst een nacht over twee Brusselse dagen", () => {
    const rows = buildPrestaties({
      people: [{ id: "a", label: "A" }],
      punches: [
        { userId: "a", kind: "in", at: at("2026-07-01", "22:00") },
        { userId: "a", kind: "out", at: at("2026-07-02", "06:00") },
      ],
      regeling: EMPTY_REGELING,
      vakantie: [],
      start: "2026-07-01",
      end: "2026-07-02",
    });
    expect(rows[0].days.map((day) => `${day.day} ${day.minutesLabel}`)).toEqual(["2026-07-01 2 u", "2026-07-02 6 u"]);
    expect(rows[0].totalLabel).toBe("8 u");
    expect(rows[0].regelingLabel).toBeNull();
  });

  it("verwacht niets op een feestdag, een vakantiedag of een lege regeling", () => {
    const worked = buildPrestaties({
      people: [{ id: "a", label: "A" }],
      punches: [
        { userId: "a", kind: "in", at: at("2026-07-21", "08:00") },
        { userId: "a", kind: "out", at: at("2026-07-21", "12:00") },
      ],
      regeling: filled,
      vakantie: [],
      start: "2026-07-21",
      end: "2026-07-21",
      alwaysUserId: "a",
    });
    expect(worked[0].days[0].feestdag).toBe("Nationale feestdag");
    expect(worked[0].days[0].minutesLabel).toBe("4 u");
    expect(worked[0].days[0].regelingMinutes).toBeNull();

    const off = buildPrestaties({
      people: [{ id: "a", label: "A" }],
      punches: [],
      regeling: filled,
      vakantie: [{ userId: "a", day: DAY }],
      start: DAY,
      end: DAY,
      alwaysUserId: "a",
    });
    expect(off[0].days[0].vakantie).toBe(true);
    expect(off[0].days[0].minutesLabel).toBeNull();
    expect(off[0].days[0].regelingMinutes).toBeNull();
    expect(off[0].totalLabel).toBeNull();

    const empty = buildPrestaties({
      people: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
      punches: [],
      regeling: EMPTY_REGELING,
      vakantie: [],
      start: DAY,
      end: DAY,
      alwaysUserId: "a",
    });
    expect(empty.map((row) => row.userId)).toEqual(["a"]);
    expect(empty[0].days).toEqual([]);
    expect(empty[0].regelingMinutes).toBeNull();
  });

  it("leest alleen ingevulde uren", () => {
    expect(parseUrenInput("")).toBeNull();
    expect(parseUrenInput("7:30")).toBe(450);
    expect(parseUrenInput("7u30")).toBe(450);
    expect(parseUrenInput("7,5")).toBe(450);
    expect(parseUrenInput("7")).toBe(420);
    expect(parseUrenInput("geen")).toBe("invalid");
    expect(formatMinutes(450)).toBe("7 u 30");
    expect(periodeBounds("2026-07-01", "week").start).toBe("2026-06-29");
  });
});
