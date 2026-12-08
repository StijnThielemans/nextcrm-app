import { SalesError } from "../errors";
import { PLANNING_CREW, officeJobOpen } from "../planning";
import {
  GLASS_TYPES,
  INSTALLATION_CREW,
  TRUCK_LABELS,
  TRUCKS,
  WINDOW_SERIES,
  cylinderKeyedFor,
  glassNoteFor,
  handleNoteFor,
  installationCrewLabel,
  installationCrewPlan,
  knownInstallationCrew,
  knownSeries,
  parseCheckIn,
  parseDossierRemark,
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

  it("lists the installation crew in the given order", () => {
    expect(INSTALLATION_CREW.map((row) => row.name)).toEqual([
      "MICHA",
      "YVES DN",
      "GLASPLOEG",
      "YVES VB",
      "RAFAL",
      "RAFROL",
      "DAVY",
      "ION F",
      "ION G",
      "ION S",
      "KRISTOF DE PAUW",
      "NICULAI",
      "VLADI C",
    ]);
    expect(TRUCKS).toEqual(["DAF", "VOLVO"]);
    expect(TRUCK_LABELS).toEqual({ DAF: "DAF", VOLVO: "VOLVO" });
    const people = PLANNING_CREW.filter((row) => row.kind === "person");
    expect(people.map((row) => row.name)).toEqual(INSTALLATION_CREW.map((row) => row.name));
    expect(people.map((row) => row.image)).toEqual([
      "/planning/hoofd-01.png",
      "/planning/hoofd-02.png",
      "/planning/hoofd-03.png",
      "/planning/hoofd-04.png",
      "/planning/hoofd-05.png",
      "/planning/hoofd-06.png",
      "/planning/hoofd-07.png",
      "/planning/hoofd-08.png",
      "/planning/hoofd-09.png",
      "/planning/hoofd-10.png",
      "/planning/hoofd-11.png",
      "/planning/hoofd-12.png",
      "/planning/hoofd-13.png",
    ]);
    expect(PLANNING_CREW.filter((row) => row.kind === "truck").map((row) => [row.id, row.name])).toEqual([
      ["vrachtwagen-1", "DAF"],
      ["vrachtwagen-2", "VOLVO"],
    ]);
  });

  it("keeps a stored name outside the list and leaves the trucks out", () => {
    expect(knownInstallationCrew(["vladi-c", "albert-einstein", "vrachtwagen-1", "micha", "albert-einstein"])).toEqual([
      "micha",
      "vladi-c",
      "albert-einstein",
    ]);
    expect(installationCrewLabel("micha")).toBe("MICHA");
    expect(installationCrewLabel("albert-einstein")).toBe("Albert Einstein");
    expect(installationCrewLabel("vrachtwagen-1")).toBe("DAF");
    expect(installationCrewLabel("vrachtwagen-2")).toBe("VOLVO");
    expect(installationCrewLabel("bewaarde-naam")).toBe("bewaarde-naam");
  });

  it("rewrites the chosen crew and leaves trucks and stored names outside the list", () => {
    const plan = installationCrewPlan({
      days: ["2026-12-01", "2026-12-02"],
      wanted: ["yves-dn"],
      existing: [
        { id: "a", resource: "micha", day: "2026-12-01" },
        { id: "old", resource: "albert-einstein", day: "2026-12-01" },
        { id: "truck", resource: "vrachtwagen-1", day: "2026-12-01" },
      ],
    });
    expect(plan.deleteIds).toEqual(["a"]);
    expect(plan.create).toEqual([
      { resource: "yves-dn", day: "2026-12-01" },
      { resource: "yves-dn", day: "2026-12-02" },
    ]);
  });

  it("keeps an empty dossier remark empty and rejects a text that is too long", () => {
    expect(parseDossierRemark(null)).toBeNull();
    expect(parseDossierRemark("")).toBeNull();
    expect(parseDossierRemark("  Dorpel links  ")).toBe("Dorpel links");
    expect(() => parseDossierRemark("x".repeat(4001))).toThrow(SalesError);
  });

  it("only accepts people from the installation crew", () => {
    expect(parseInstallationCrew(["yves-dn", "yves-dn", "micha"])).toEqual(["micha", "yves-dn"]);
    expect(() => parseInstallationCrew(["vrachtwagen-1"])).toThrow(SalesError);
    expect(() => parseInstallationCrew(["onbekend"])).toThrow(SalesError);
    expect(() => parseInstallationCrew(["albert-einstein"])).toThrow(SalesError);
  });
});
