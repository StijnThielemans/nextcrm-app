import type { ProjectScreenData } from "@/lib/sales/projects";

import { werfficheCoverLines } from "../werffiche-cover";

const address = {
  name: null,
  street: null,
  postalCode: null,
  city: null,
  country: null,
  phone: null,
  mobile: null,
  email: null,
  vat: null,
  vatChoice: null,
  role: null,
};

function project(patch: Partial<ProjectScreenData> = {}): ProjectScreenData {
  return {
    id: "p1",
    projectNumber: "1000000126",
    dossierNumber: null,
    name: null,
    status: "PROJECT",
    seller: null,
    projectLeader: null,
    series: [],
    glassType: null,
    glassNote: null,
    glassDelivery: null,
    measurementDate: null,
    checkIn: null,
    contactName: null,
    installationCrew: [],
    truck: null,
    parkingBan: null,
    aerialPlatform: null,
    spider: null,
    movingLift: null,
    finishes: [],
    trafficSigns: false,
    hasScreens: false,
    hasShutters: false,
    frameColor: null,
    screenFabric: null,
    screenMotor: null,
    screenBrand: null,
    shutterSlat: null,
    shutterMotor: null,
    shutterBrand: null,
    handle: null,
    handleNote: null,
    pull: null,
    pullNote: null,
    cylinder: null,
    cylinderKeyedAlike: false,
    slidingHandle: null,
    slidingHandleButton: false,
    techEpb: null,
    techAcoustics: null,
    techSpec: null,
    chassisWorkDays: null,
    glassWorkDays: null,
    chassisPlanStart: null,
    chassisPlanEnd: null,
    glassPlanStart: null,
    glassPlanEnd: null,
    projectGroup: null,
    priceRequestDate: null,
    customerId: null,
    customerName: null,
    architectName: null,
    architectExternalId: null,
    customerAddress: address,
    siteStreet: null,
    sitePostalCode: null,
    siteCity: null,
    siteCountry: null,
    billingAddress: address,
    projectNotes: null,
    projectRemark: null,
    nextStep: null,
    quotes: [],
    documents: [],
    followUps: [],
    werffotoProjectUsed: false,
    ...patch,
    customerAddress: { ...address, ...patch.customerAddress },
  };
}

function value(lines: { label: string; value: string }[], label: string) {
  return lines.find((line) => line.label === label)?.value;
}

describe("werffiche cover lines", () => {
  it("omits empty fields and checkbox lines that are not true", () => {
    const labels = werfficheCoverLines(project()).map((line) => line.label);
    expect(labels).toEqual(["Projectnummer"]);
    expect(labels).not.toContain("Screens");
    expect(labels).not.toContain("Rolluiken");
    expect(labels).not.toContain("Gelijksluitend");
    expect(labels).not.toContain("Knop voorzien");
    expect(labels).not.toContain("Verkeersborden");
    expect(labels).not.toContain("Telefoon");
    expect(labels).not.toContain("Geschatte werkdagen chassis");
  });

  it("prints the fields that are actually filled in", () => {
    const lines = werfficheCoverLines(project({
      name: "Villa",
      customerName: "Jan Peeters",
      customerAddress: { ...address, phone: "03 000 00 00", street: "Kerkstraat 1", postalCode: "2000", city: "Antwerpen" },
      siteStreet: "Werfweg 2",
      siteCity: "Gent",
      measurementDate: "2026-03-05",
      hasScreens: true,
      cylinderKeyedAlike: true,
      trafficSigns: true,
      slidingHandleButton: true,
      chassisWorkDays: 4,
      series: ["MASTERLINE"],
      installationCrew: ["albert-einstein"],
      glassType: "DUBBEL",
      glassNote: "33.1",
    }));
    expect(value(lines, "Projectnaam")).toBe("Villa");
    expect(value(lines, "Klant")).toBe("Jan Peeters");
    expect(value(lines, "Telefoon")).toBe("03 000 00 00");
    expect(value(lines, "Klantadres")).toBe("Kerkstraat 1, 2000 Antwerpen");
    expect(value(lines, "Werfadres")).toBe("Werfweg 2, Gent");
    expect(value(lines, "Opmeetdatum")).toBe("05-03-2026");
    expect(value(lines, "Screens")).toBe("Ja");
    expect(value(lines, "Gelijksluitend")).toBe("Ja");
    expect(value(lines, "Verkeersborden")).toBe("Ja");
    expect(value(lines, "Knop voorzien")).toBe("Ja");
    expect(value(lines, "Geschatte werkdagen chassis")).toBe("4");
    expect(value(lines, "Reeks")).toBe("Masterline");
    expect(value(lines, "Plaatsingsploeg")).toBe("Albert Einstein");
    expect(value(lines, "Glas")).toContain("Dubbel");
    expect(value(lines, "Glas")).toContain("33.1");
    expect(lines.some((line) => line.label === "Rolluiken")).toBe(false);
  });
});
