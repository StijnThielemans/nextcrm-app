import { SalesError } from "../errors";
import {
  GLASS_TYPES,
  WINDOW_SERIES,
  knownSeries,
  parseCheckIn,
  parseGlassType,
  parseMeasurementDate,
  parseSeries,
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
    expect(GLASS_TYPES).toEqual(["DUBBEL", "TRIEPEL", "BEIDE", "ANDERE"]);
    expect(parseGlassType("TRIEPEL")).toBe("TRIEPEL");
    expect(parseGlassType("")).toBeNull();
    expect(parseGlassType(null)).toBeNull();
    expect(() => parseGlassType("DUBBEL,TRIEPEL")).toThrow(SalesError);
    expect(() => parseGlassType(["DUBBEL"])).toThrow(SalesError);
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
});
