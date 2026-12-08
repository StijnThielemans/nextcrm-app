import { ServiceError } from "../errors";
import {
  billableLines,
  conceptFromAmounts,
  customerNotice,
  finishHoldAssignment,
  liftOrder,
  lineAmountCent,
  originFits,
  originsFor,
  parseFlow,
  regionFromPostal,
  reserveDay,
  statusForOutcome,
  warehouseMark,
} from "../flow";

describe("service flows", () => {
  it("keeps the two sources apart", () => {
    expect(originsFor("SERVICEOPDRACHT")).toEqual(["EMAIL", "COLLEAGUE", "PHONE", "WHATSAPP"]);
    expect(originsFor("AFWERKING")).toEqual(["PROJECT_LEADER"]);
    expect(originFits("SERVICEOPDRACHT", "WHATSAPP")).toBe(true);
    expect(originFits("SERVICEOPDRACHT", "PROJECT_LEADER")).toBe(false);
    expect(originFits("AFWERKING", "EMAIL")).toBe(false);
    expect(() => parseFlow({ flow: "SERVICEOPDRACHT", origin: "SITE" })).toThrow(ServiceError);
    expect(() => parseFlow({ flow: "AFWERKING", origin: "PHONE" })).toThrow(ServiceError);
  });

  it("reads the region from the postal code and reserves four weeks after delivery", () => {
    expect(regionFromPostal("9000")).toBe("Oost-Vlaanderen");
    expect(regionFromPostal("2000")).toBe("Antwerpen");
    expect(regionFromPostal("3500")).toBe("Limburg");
    expect(regionFromPostal("")).toBeNull();
    expect(reserveDay("2026-01-05")).toBe("2026-02-02");
    expect(reserveDay("geen")).toBeNull();
    const held = parseFlow({
      flow: "AFWERKING",
      origin: "PROJECT_LEADER",
      articlesOnOrder: true,
      deliveryOn: "2026-03-02",
      planImmediately: true,
    });
    expect(held.reserveOn).toBe("2026-03-30");
    expect(held.planImmediately).toBe(false);
    expect(held.customerNotified).toBe(false);
    expect(finishHoldAssignment(held)).toBe("Afwerking onder voorbehoud 2026-03-30. Niet afgesproken.");
    const now = parseFlow({
      flow: "AFWERKING",
      origin: "PROJECT_LEADER",
      articlesOnOrder: false,
      planImmediately: true,
    });
    expect(now.reserveOn).toBeNull();
    expect(finishHoldAssignment(now)).toContain("niet in bestelling");
  });

  it("records ticks without an external order, a mail or a message", () => {
    expect(liftOrder(true)).toEqual({ recorded: true, external: false });
    expect(customerNotice(true)).toEqual({ recorded: true, sendsMail: false });
    expect(warehouseMark(true)).toEqual({ visibleOnDossier: true, sendsMessage: false });
    const sheet = parseFlow({
      flow: "AFWERKING",
      origin: "PROJECT_LEADER",
      liftOrdered: true,
      customerNotified: true,
      reportToStijn: true,
      tvh: true,
    });
    expect(sheet.liftOrdered).toBe(true);
    expect(sheet.reportToStijn).toBe(true);
    expect(sheet.tvh).toBe(true);
    expect(parseFlow({ flow: "SERVICEOPDRACHT", origin: "EMAIL", tvh: true, reportToStijn: true }).tvh).toBe(false);
  });

  it("builds a draft only from amounts that already exist", () => {
    expect(lineAmountCent(12.5, 2, null)).toBe(2500);
    expect(lineAmountCent(null, null, 0)).toBeNull();
    expect(lineAmountCent(null, 2, null)).toBeNull();
    const hours = { label: "Uren (2 u)", quantity: 2, unit: "u", amountCent: null, btw: "—" };
    const part = { label: "Scharnier", quantity: 2, unit: "st", amountCent: null, btw: "—" };
    expect(conceptFromAmounts({
      id: "f1",
      number: "DNV-1",
      customer: "Klant",
      datum: "2026-12-08",
      reference: "DNV-1",
      lines: [hours, part],
    })).toBeNull();
    expect(billableLines([hours, part])).toEqual([]);
    const priced = conceptFromAmounts({
      id: "f1",
      number: "1001",
      customer: "Klant",
      datum: "2026-12-08",
      reference: "P-9",
      lines: [hours, { label: "Scharnier", quantity: 2, unit: "st", amountCent: 2500, btw: "21%" }],
    });
    expect(priced?.herkomst).toBe("dienst");
    expect(priced?.vastBedragCent).toBe(2500);
    expect(priced?.nummer).toBe("DNV-1001");
    expect(priced?.regels.map((line) => line.omschrijving)).toEqual(["Scharnier"]);
    expect(priced?.regels.some((line) => line.omschrijving.startsWith("Uren"))).toBe(false);
  });

  it("sends unresolved work back to analysis and invoices only when a draft exists", () => {
    expect(statusForOutcome("NIET_OPGELOST", false)).toBe("IN_BEHANDELING");
    expect(statusForOutcome("TERUG_ANALYSE", true)).toBe("IN_BEHANDELING");
    expect(statusForOutcome("TERUG_PROJECTLEIDER", false)).toBe("IN_BEHANDELING");
    expect(statusForOutcome("OPGELOST", false)).toBeNull();
    expect(statusForOutcome("OPGELOST", true)).toBe("AFGEROND");
    expect(statusForOutcome("ALLES_IN_ORDE", true)).toBe("AFGEROND");
    expect(() => parseFlow({ flow: "SERVICEOPDRACHT", origin: "PHONE", after: "ALLES_IN_ORDE" })).toThrow(ServiceError);
    expect(() => parseFlow({ flow: "AFWERKING", origin: "PROJECT_LEADER", after: "OPGELOST" })).toThrow(ServiceError);
  });
});
