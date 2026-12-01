import {
  BUILTIN_BROODJES_NAMES,
  BROODJES_MEMORY_WEEKS,
  addCalendarDays,
  broodjesNameKey,
  formatFriday,
  fridayKey,
  isValidBroodjesName,
  normalizeBroodjesName,
  pickWeighted,
  rosterOrder,
  weightsFor,
  wheelLandingRotation,
  wheelSegmentAngle,
} from "@/lib/broodjes/fairness";

describe("fridayKey (kalenderweek in Europe/Brussels)", () => {
  it("gebruikt de vrijdag van de lopende week, ook rond middernacht en zomertijd", () => {
    expect(fridayKey(new Date("2026-12-04T22:30:00.000Z"))).toBe("2026-12-04");
    expect(fridayKey(new Date("2026-12-04T23:30:00.000Z"))).toBe("2026-12-04");
    expect(fridayKey(new Date("2026-12-05T12:00:00.000Z"))).toBe("2026-12-04");
    expect(fridayKey(new Date("2026-12-06T12:00:00.000Z"))).toBe("2026-12-04");
    expect(fridayKey(new Date("2026-12-07T08:00:00.000Z"))).toBe("2026-12-11");
    expect(fridayKey(new Date("2026-12-31T22:00:00.000Z"))).toBe("2027-01-01");
    expect(fridayKey(new Date("2026-03-29T00:30:00.000Z"))).toBe("2026-03-27");
    expect(fridayKey(new Date("2026-03-29T22:30:00.000Z"))).toBe("2026-04-03");
    expect(fridayKey(new Date("2026-10-25T00:30:00.000Z"))).toBe("2026-10-23");
    expect(fridayKey(new Date("2026-10-25T02:30:00.000Z"))).toBe("2026-10-23");
  });
});

describe("gewichten over de vrijdagen", () => {
  const current = "2026-12-04";

  it("geeft iedereen even veel kans als er nog geen vrijdag is", () => {
    expect(weightsFor(["Jelle", "Lotte"], [], current)).toEqual([
      BROODJES_MEMORY_WEEKS ** 2,
      BROODJES_MEMORY_WEEKS ** 2,
    ]);
  });

  it("geeft wie vorige vrijdag ging een kleiner gewicht dan wie nooit ging", () => {
    const [recent, never] = weightsFor(
      ["Robbe", "Jelle"],
      [{ friday: addCalendarDays(current, -7), name: "Robbe" }],
      current,
    );
    expect(recent).toBe(1);
    expect(never).toBeGreaterThan(recent);
  });

  it("telt een zelf toegevoegde naam mee, ongeacht hoofdletters", () => {
    const [lotte, jelle] = weightsFor(
      ["Lotte", "Jelle"],
      [{ friday: addCalendarDays(current, -7), name: "lotte" }],
      current,
    );
    expect(lotte).toBe(1);
    expect(jelle).toBeGreaterThan(lotte);
  });

  it("negeert de keuze van deze vrijdag, zodat opnieuw draaien die vervangt", () => {
    const history = [
      { friday: current, name: "Stijn" },
      { friday: addCalendarDays(current, -14), name: "Stijn" },
    ];
    const [stijn] = weightsFor(["Stijn"], history, current);
    expect(stijn).toBe(4);
  });

  it("laat wie al langer dan het geheugen niet ging even zwaar wegen als wie nooit ging", () => {
    const ancient = addCalendarDays(current, -(BROODJES_MEMORY_WEEKS + 3) * 7);
    const [oldHand, newcomer] = weightsFor(
      ["Aaron", "Lotte"],
      [{ friday: ancient, name: "Aaron" }],
      current,
    );
    expect(oldHand).toBe(BROODJES_MEMORY_WEEKS ** 2);
    expect(newcomer).toBe(oldHand);
  });
});

describe("trekking en rad", () => {
  it("kiest volgens de gewichtsgrenzen", () => {
    expect(pickWeighted(["A", "B"], [1, 3], () => 0)).toBe("A");
    expect(pickWeighted(["A", "B"], [1, 3], () => 0.249999)).toBe("A");
    expect(pickWeighted(["A", "B"], [1, 3], () => 0.25)).toBe("B");
    expect(pickWeighted(["A"], [4], () => 0.9)).toBe("A");
  });

  it("houdt de volgorde van het rad en laat onbekende namen vallen", () => {
    expect(rosterOrder([...BUILTIN_BROODJES_NAMES, "Lotte"], ["lotte", "Aaron", "Niemand", "jelle"])).toEqual([
      "Jelle",
      "Aaron",
      "Lotte",
    ]);
  });

  it("laat het gekozen segment onder de wijzer vallen", () => {
    const next = wheelLandingRotation(10, 4, 0);
    expect(next - 10).toBeGreaterThanOrEqual(5 * 360);
    expect(((next % 360) + 360) % 360).toBeCloseTo(315);
    expect(wheelSegmentAngle(4, 0)).toBeCloseTo(45);
  });

  it("houdt één naam onder de wijzer", () => {
    expect(wheelSegmentAngle(1, 0)).toBe(0);
    const next = wheelLandingRotation(20, 1, 0);
    expect(next - 20).toBeGreaterThanOrEqual(5 * 360);
    expect(((next % 360) + 360) % 360).toBeCloseTo(0);
  });
});

describe("gewone namen", () => {
  it("aanvaardt een naam en weigert extra tekens", () => {
    expect(normalizeBroodjesName("  Marie  Claire ")).toBe("Marie Claire");
    expect(isValidBroodjesName("Marie-Claire")).toBe(true);
    expect(isValidBroodjesName("D'Hondt")).toBe(true);
    expect(isValidBroodjesName("Élodie")).toBe(true);
    expect(isValidBroodjesName("")).toBe(false);
    expect(isValidBroodjesName("Robbe 2")).toBe(false);
    expect(isValidBroodjesName("Lotte@werk")).toBe(false);
    expect(broodjesNameKey("Lotte")).toBe(broodjesNameKey("lotte"));
  });

  it("schrijft een vrijdag in het Nederlands", () => {
    expect(formatFriday("2026-12-04")).toMatch(/vrijdag/i);
    expect(formatFriday("2026-12-04")).toMatch(/4/);
    expect(formatFriday("2026-12-04")).toMatch(/december/i);
    expect(formatFriday("2026-12-04")).toMatch(/2026/);
    expect(formatFriday("2026-12-04", "short")).toBe("4 december");
  });
});
