import { SalesError } from "../errors";
import { officeJobOpen } from "../planning";
import {
  GLASS_TYPES,
  WINDOW_SERIES,
  cylinderKeyedFor,
  glassNoteFor,
  handleNoteFor,
  installationCrewPlan,
  knownSeries,
  parseCheckIn,
  parseProjectNotes,
  parseFinishes,
  parseGlassType,
  parseInstallationCrew,
  parseMeasurementDate,
  parseSeries,
  pullNoteFor,
} from "../project-overview";

describe("project overview choices", () => {
  it("keeps the series labels in list order", () => {
    expect(WINDOW_SERIES.map((row) => row.label)).toEqual([
      "Masterline",
      "SL38 Classic Classic",
      "SL38 Cubic Classic",
      "SL38 Functional",
      "CP130",
      "CP155",
      "Masterpatio",
      "Hi-Finity",
    ]);
  });

  it("accepts several series at once and drops duplicates", () => {
    expect(parseSeries(["CP155", "MASTERLINE", "CP155", "HI_FINITY"])).toEqual([
      "MASTERLINE",
      "CP155",
      "HI_FINITY",
    ]);
    expect(parseSeries([])).toEqual([]);
  });

  it("rejects a series outside the list", () => {
    expect(() => parseSeries(["SL38 Classic"])).toThrow(SalesError);
    expect(() => parseSeries("MASTERLINE")).toThrow(SalesError);
    expect(() => parseSeries(null)).toThrow(SalesError);
  });

  it("reads stored series in list order and ignores unknown values", () => {
    expect(knownSeries(["CP130", "nope", "MASTERLINE"])).toEqual(["MASTERLINE", "CP130"]);
    expect(knownSeries(null)).toEqual([]);
  });

  it("keeps one glass choice and allows clearing it", () => {
    expect(GLASS_TYPES).toEqual(["DUBBEL", "TRIEPEL", "ANDERE"]);
    expect(parseGlassType("TRIEPEL")).toBe("TRIEPEL");
    expect(parseGlassType("")).toBeNull();
    expect(parseGlassType(null)).toBeNull();
    expect(() => parseGlassType("BEIDE")).toThrow(SalesError);
    expect(() => parseGlassType("DUBBEL,TRIEPEL")).toThrow(SalesError);
    expect(() => parseGlassType(["DUBBEL"])).toThrow(SalesError);
    expect(glassNoteFor("ANDERE", "gelaagd")).toBe("gelaagd");
    expect(glassNoteFor("DUBBEL", "gelaagd")).toBeNull();
  });

  it("stores a real survey date or an empty field", () => {
    expect(parseMeasurementDate("2026-11-29")).toBe("2026-11-29");
    expect(parseMeasurementDate("")).toBeNull();
    expect(parseMeasurementDate(null)).toBeNull();
    expect(() => parseMeasurementDate("29-11-2026")).toThrow(SalesError);
    expect(() => parseMeasurementDate("2026-02-31")).toThrow(SalesError);
  });

  it("keeps check-in as text and trims it", () => {
    expect(parseCheckIn("  ploeg A  ")).toBe("ploeg A");
    expect(parseCheckIn("")).toBeNull();
    expect(parseCheckIn("   ")).toBeNull();
    expect(() => parseCheckIn("x".repeat(201))).toThrow(SalesError);
    expect(() => parseCheckIn(12)).toThrow(SalesError);
  });

  it("keeps project instructions as text", () => {
    expect(parseProjectNotes("  deur links  ")).toBe("deur links");
    expect(parseProjectNotes("")).toBeNull();
    expect(() => parseProjectNotes("x".repeat(4001))).toThrow(SalesError);
  });

  it("keeps finishes, handles and the security-cylinder box inside their choices", () => {
    expect(parseFinishes(["ALARM", "FOLIES", "FOLIES"])).toEqual(["FOLIES", "ALARM"]);
    expect(() => parseFinishes(["verf"])).toThrow(SalesError);
    expect(handleNoteFor("OTHER", "hout")).toBe("hout");
    expect(handleNoteFor("TOUCH", "hout")).toBeNull();
    expect(pullNoteFor("FENEKO", "links")).toBe("links");
    expect(pullNoteFor("REYNAERS", "links")).toBeNull();
    expect(cylinderKeyedFor("SECURITY", true)).toBe(true);
    expect(cylinderKeyedFor("STANDARD", true)).toBe(false);
  });

  it("follows the binnendienst card only while that card exists", () => {
    const open = {
      projectleidingAction: true,
      projectNumber: "1000000126",
      chassisWorkDays: null,
      glassWorkDays: null,
    };
    expect(officeJobOpen(open)).toBe(true);
    expect(officeJobOpen({ ...open, chassisWorkDays: 2 })).toBe(false);
    expect(officeJobOpen({ ...open, projectleidingAction: false })).toBe(false);
  });

  it("rewrites the same planning people and leaves the calendar trucks", () => {
    const plan = installationCrewPlan({
      days: ["2026-12-01", "2026-12-02"],
      wanted: ["marie-curie"],
      existing: [
        { id: "a", resource: "albert-einstein", day: "2026-12-01" },
        { id: "truck", resource: "vrachtwagen-1", day: "2026-12-01" },
      ],
    });
    expect(plan.deleteIds).toEqual(["a"]);
    expect(plan.create).toEqual([
      { resource: "marie-curie", day: "2026-12-01" },
      { resource: "marie-curie", day: "2026-12-02" },
    ]);
  });

  it("only accepts people who already exist on the planning crew", () => {
    expect(parseInstallationCrew(["marie-curie", "marie-curie"])).toEqual(["marie-curie"]);
    expect(() => parseInstallationCrew(["vrachtwagen-1"])).toThrow(SalesError);
    expect(() => parseInstallationCrew(["onbekend"])).toThrow(SalesError);
  });
});
