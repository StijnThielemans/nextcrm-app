const slots: unknown[] = [];
let slot = 0;
function resetHooks() {
  slot = 0;
  slots.length = 0;
}
jest.mock("react", () => {
  const actual = jest.requireActual("react");
  return {
    ...actual,
    useState: (init: unknown) => {
      const i = slot++;
      if (!(i in slots)) slots[i] = typeof init === "function" ? (init as () => unknown)() : init;
      return [slots[i], (next: unknown) => {
        slots[i] = typeof next === "function" ? (next as (value: unknown) => unknown)(slots[i]) : next;
      }];
    },
    useRef: (init: unknown) => {
      const i = slot++;
      if (!(i in slots)) slots[i] = { current: init };
      return slots[i];
    },
  };
});

function translator(key: string) {
  const labels: Record<string, string> = {
    "tabs.algemeen": "Algemeen",
    groupPlacement: "Plaatsing",
    "tabs.planning": "Planning",
  };
  return labels[key] ?? key;
}
translator.has = () => false;

jest.mock("@prisma/client", () => ({
  Prisma: {
    Decimal: class Decimal {
      constructor(value: unknown) {
        this.value = value;
      }
      value: unknown;
    },
  },
}));
jest.mock("next-intl", () => ({ useTranslations: () => translator }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => translator }));
jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
  Link: ({ children }: { children?: unknown }) => children ?? null,
}));
jest.mock("@/actions/crm/sales/actions", () => ({
  setInstallationCrewAction: jest.fn(),
  setProjectOverviewAction: jest.fn(),
  setPlanningWorkDaysAction: jest.fn(),
}));
jest.mock("@/actions/crm/projectleiding/order-follow", () => ({
  analyzeOrderConfirmationAction: jest.fn(),
  saveOrderDeliveryDateAction: jest.fn(),
  markOrderDeliveredAction: jest.fn(),
  unmarkOrderDeliveredAction: jest.fn(),
}));
jest.mock("@/actions/crm/projectleiding/vordering", () => ({
  saveVorderingPercentAction: jest.fn(),
  saveVorderingMeerwerkAction: jest.fn(),
  createVorderingFactuurAction: jest.fn(),
}));
jest.mock("@/actions/crm/projectleiding/calculatie", () => ({
  uploadCalculatieOverzichtAction: jest.fn(),
}));
jest.mock("@/actions/crm/projectleiding/raamfiches", () => ({
  saveRaamficheNoteAction: jest.fn(),
  saveRaamfichePdfAction: jest.fn(),
  savePostInstallChecklistAction: jest.fn(),
  saveMaterialListAction: jest.fn(),
  previewWerfficheAction: jest.fn(),
}));

import React, { type ReactElement } from "react";
import type { ProjectScreenData } from "@/lib/sales/projects";
import { ProjectScreen } from "../ProjectScreen";

(global as unknown as { React: typeof React }).React = React;

type El = ReactElement<Record<string, unknown>> & { type: unknown };

function expand(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(expand);
  if (!node || typeof node !== "object" || !("type" in node) || !("props" in node)) return node;
  const el = node as El;
  if (typeof el.type === "function") {
    const name = (el.type as { name?: string }).name;
    if (name === "ProjectSections" || name === "ProjectDossierFields" || name === "Block" || name === "CollapsibleBlock" || name === "ProjectOverviewBar" || name === "ProjectFactuur" || name === "FieldCard" || name === "GridValue" || name === "DossierPlanningAppointments" || name === "ServiceDossierBlock" || name === "PlanningWorkDays" || name === "WorkDayField" || name === "Choice" || name === "TextField" || name === "Flag" || name === "DoelUrenBlok") {
      if (name === "ProjectDossierFields") resetHooks();
      return expand((el.type as (props: unknown) => unknown)(el.props));
    }
  }
  if (el.type === React.Fragment) return expand(el.props.children);
  return { type: el.type, props: { ...el.props, children: expand(el.props.children) } };
}

function walk(node: unknown, visit: (el: El) => void) {
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, visit));
    return;
  }
  if (!node || typeof node !== "object" || !("props" in node)) return;
  const el = node as El;
  visit(el);
  walk(el.props.children, visit);
}

function find(node: unknown, match: (props: Record<string, unknown>) => boolean): El | undefined {
  let found: El | undefined;
  walk(node, (el) => {
    if (!found && match(el.props)) found = el;
  });
  return found;
}

function sectionIdsUnder(node: unknown) {
  const ids: string[] = [];
  walk(node, (el) => {
    const id = el.props["data-testid"];
    if (typeof id === "string" && id.startsWith("project-section-")) ids.push(id);
  });
  return ids;
}

function elementChildren(node: El | undefined): El[] {
  if (!node) return [];
  const raw = node.props.children;
  const list = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
  return list.filter((child): child is El => Boolean(child) && typeof child === "object" && "props" in (child as object));
}

function textOf(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node) return textOf((node as El).props.children);
  return "";
}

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

function project(): ProjectScreenData {
  return {
    id: "p1",
    projectNumber: "1000000126",
    dossierNumber: "OFF-2026-0001",
    name: "Ramen",
    status: "GEWONNEN",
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
    werffotoProjectUsed: false,
    followUps: [],
  };
}

describe("project dossier blocks", () => {
  it("puts Plaatsing and Planning under Algemeen as their own blocks", async () => {
    const tree = expand(await ProjectScreen({
      project: project(),
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
    }));

    const sectionIds: string[] = [];
    walk(tree, (el) => {
      const id = el.props["data-testid"];
      if (typeof id === "string" && id.startsWith("project-section-")) sectionIds.push(id);
    });

    expect(sectionIds.slice(0, 2)).toEqual([
      "project-section-algemeen",
      "project-section-plaatsing",
    ]);
    expect(textOf(find(tree, (props) => props.id === "project-heading-algemeen"))).toBe("Algemeen");
    expect(textOf(find(tree, (props) => props.id === "project-heading-plaatsing"))).toBe("Plaatsing · Planning · Dienst na verkoop");

    const algemeen = find(tree, (props) => props["data-testid"] === "project-panel-algemeen");
    expect(find(algemeen, (props) => props["data-testid"] === "project-dossier-fields")).toBeDefined();
    expect(find(algemeen, (props) => props["data-testid"] === "project-placement")).toBeUndefined();
    expect(find(algemeen, (props) => props["data-testid"] === "project-planning")).toBeUndefined();
    const plaatsing = find(tree, (props) => props["data-testid"] === "project-panel-plaatsing");
    expect(find(plaatsing, (props) => props["data-testid"] === "project-placement")).toBeDefined();
    expect(find(plaatsing, (props) => props["data-testid"] === "project-planning")).toBeDefined();
    expect(find(plaatsing, (props) => props["data-testid"] === "project-part-service")).toBeDefined();
    expect(sectionIds).toEqual(expect.arrayContaining([
      "project-section-facturatie",
      "project-section-raamfiches",
      "project-section-positieoverzicht",
    ]));
    expect(textOf(find(tree, (props) => props.id === "project-heading-materiaallijst"))).toBe("Materiaallijst");
    let materiaal: El | undefined;
    walk(tree, (el) => {
      if (!materiaal && typeof el.type === "function" && (el.type as { name?: string }).name === "Materiaallijst") materiaal = el;
    });
    expect(materiaal?.props.locked).toBe(false);
    expect(materiaal?.props.status).toBeUndefined();
    expect(textOf(find(tree, (props) => props.id === "project-heading-raamfiches"))).toBe("Raamfiches · Checklist na plaatsing · Vordering");
    expect(textOf(find(tree, (props) => props.id === "project-heading-positieoverzicht"))).toBe("Positieoverzicht");
    expect(textOf(find(tree, (props) => props.id === "project-heading-bestellingen"))).toBe("Bestellingen");
    expect(sectionIds).toEqual(expect.arrayContaining(["project-section-bestellingen"]));

    const columns = find(tree, (props) => props["data-testid"] === "project-columns");
    expect(String(columns?.props.className)).toContain("grid-cols-1");
    expect(String(columns?.props.className)).toContain("md:grid-cols-2");
    expect(sectionIdsUnder(find(tree, (props) => props["data-testid"] === "project-column-left"))).toEqual([
      "project-section-bestanden",
      "project-section-positieoverzicht",
    ]);
    expect(sectionIdsUnder(find(tree, (props) => props["data-testid"] === "project-column-right"))).toEqual([
      "project-section-materiaallijst",
      "project-section-facturatie",
      "project-section-bestellingen",
      "project-section-taken",
      "project-section-comm",
      "project-section-subprojecten",
    ]);
    const full = find(tree, (props) => props["data-testid"] === "project-column-full");
    expect(String(full?.props.className)).toContain("md:col-span-2");
    expect(sectionIdsUnder(full)).toEqual(["project-section-raamfiches"]);
    const parties = find(tree, (props) => props["data-testid"] === "project-parties");
    const overview = find(parties, (props) => props["data-testid"] === "project-overview-bar");
    expect(overview).toBeDefined();
    expect(find(overview, (props) => props["data-testid"] === "project-inhoud")).toBeDefined();
    expect(find(overview, (props) => props["data-testid"] === "project-identity")).toBeDefined();
    expect(find(parties, (props) => props.testId === "customer-address")).toBeDefined();
    expect(find(parties, (props) => props.testId === "site-address")).toBeDefined();
    expect(find(parties, (props) => props.testId === "billing-address")).toBeDefined();
    expect(find(parties, (props) => props.testId === "project-contact")).toBeDefined();
    const partyClasses: string[] = [];
    walk(parties, (el) => {
      if (typeof el.props.className === "string") partyClasses.push(el.props.className);
    });
    const partyClass = partyClasses.join(" ");
    expect(partyClass).not.toContain("self-start");
    expect(partyClass).not.toContain("bg-[hsl(215_14%_84%)]");
    expect(partyClass).not.toContain("min-h-");
    expect(String(overview?.props.className)).toContain("bg-white");
    const addressRow = find(parties, (props) => props["data-testid"] === "project-address-row");
    expect(String(addressRow?.props.className)).toContain("tilo-cells");
    expect(String(addressRow?.props.className)).toContain("xl:grid-cols-4");
    expect(String(addressRow?.props.className)).not.toContain("self-start");
    expect(String(find(tree, (props) => props["data-testid"] === "project-section-raamfiches")?.props.className ?? "")).not.toContain("items-start");
    expect(find(tree, (props) => props["data-testid"] === "project-factuur")?.props["data-empty"]).toBe("true");
    const remark = find(tree, (props) => props["data-testid"] === "project-remark");
    expect(remark?.props["data-field"]).toBe("remark");
    expect(remark?.props["data-empty"]).toBe("true");
    expect(textOf(remark)).toContain("—");
    expect(find(tree, (props) => props["data-testid"] === "facturatie-flow")).toBeUndefined();
    expect(sectionIds).not.toContain("project-section-notities");
    expect(textOf(find(tree, (props) => props["data-testid"] === "project-uren"))).toContain("Nog geen uren.");
  });

  it("zet de nacalculatie onderaan het projectdossier", async () => {
    const tree = expand(await ProjectScreen({
      project: project(),
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
    }));
    const screen = find(tree, (props) => props["data-testid"] === "project-screen");
    const names = elementChildren(screen).map((child) => {
      if (typeof child.type === "function") return (child.type as { name?: string }).name ?? "";
      return String(child.props["data-testid"] ?? "");
    });
    expect(names.at(-1)).toBe("NacalculatieBlok");
    expect(names.indexOf("project-sections")).toBeGreaterThan(-1);
    expect(names.indexOf("project-sections")).toBeLessThan(names.indexOf("NacalculatieBlok"));
    expect(names.indexOf("project-header")).toBeLessThan(names.indexOf("NacalculatieBlok"));
    const sections = find(tree, (props) => props["data-testid"] === "project-sections");
    let insideSections = false;
    walk(sections, (el) => {
      if (typeof el.type === "function" && (el.type as { name?: string }).name === "NacalculatieBlok") insideSections = true;
    });
    expect(insideSections).toBe(false);
  });

  it("toont geklokte uren op het project", async () => {
    const tree = expand(await ProjectScreen({
      project: project(),
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
      uren: {
        spans: [{
          userId: "u1",
          label: "Ideler Yannick",
          day: "2026-12-08",
          dayLabel: "dinsdag 8 december",
          from: "08:00",
          to: "10:30",
          minutes: 150,
          minutesLabel: "2 u 30",
        }],
        open: [],
        totalMinutes: 150,
        totalLabel: "2 u 30",
      },
    }));
    const block = find(tree, (props) => props["data-testid"] === "project-uren");
    expect(block?.props["data-empty"]).toBe("false");
    expect(textOf(block)).toContain("Ideler Yannick");
    expect(textOf(block)).toContain("08:00–10:30");
    expect(textOf(block)).toContain("2 u 30");
    expect(textOf(block)).not.toContain("Nog geen uren.");
  });

  it("keeps Plaatsing, Planning and Dienst na verkoop in one subdivided bar", async () => {
    const sample = project();
    const raw = await ProjectScreen({
      project: sample,
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
    });
    const tree = expand(raw);
    const bar = find(tree, (props) => props["data-testid"] === "project-execution-bar");
    expect(String(bar?.props.className)).toContain("tilo-frame");
    expect(String(bar?.props.className)).toContain("overflow-hidden");

    const frames: string[] = [];
    walk(bar, (el) => {
      if (String(el.props.className ?? "").split(/\s+/).includes("tilo-frame")) {
        frames.push(String(el.props["data-testid"] ?? ""));
      }
    });
    expect(frames).toEqual(["project-execution-bar"]);

    const split = find(bar, (props) => String(props.className ?? "").includes("xl:grid-cols-2"));
    expect(String(split?.props.className)).toContain("gap-px");
    expect(find(split, (props) => props["data-testid"] === "project-part-plaatsing")).toBeDefined();
    expect(find(split, (props) => props["data-testid"] === "project-part-planning")).toBeDefined();
    expect(find(split, (props) => props["data-testid"] === "project-part-service")).toBeUndefined();
    const servicePart = find(bar, (props) => props["data-testid"] === "project-part-service");
    expect(servicePart).toBeDefined();

    const fields: string[] = [];
    walk(bar, (el) => {
      const field = el.props["data-field"];
      if (typeof field === "string") fields.push(field);
    });
    expect(fields).toEqual(expect.arrayContaining([
      "installation-date",
      "installation-crew",
      "truck",
      "parking-ban",
      "aerial-platform",
      "spider",
      "moving-lift",
      "finishes",
      "traffic-signs",
      "work-days-chassis",
      "work-days-glass",
      "plan-start-chassis",
      "plan-end-chassis",
      "plan-start-glass",
      "plan-end-glass",
    ]));
    expect(find(bar, (props) => props["data-testid"] === "project-appointments")).toBeDefined();
    expect(textOf(bar)).toContain("Afspraken");
    expect(textOf(bar)).toContain("Folies kleven");
    expect(textOf(bar)).toContain("Afkitten");
    expect(textOf(bar)).toContain("Alarmcontacten");
    const service = find(bar, (props) => props["data-testid"] === "service-dossier-block");
    expect(String(service?.props.className ?? "")).not.toContain("tilo-frame");
    const serviceText = textOf(service);
    expect(serviceText).toContain("Dienst na verkoop");
    expect(serviceText).toContain("Nieuw dossier dienst na verkoop");
    expect(serviceText).toContain("Nummer");
    expect(serviceText).toContain("Melding");
    expect(serviceText).toContain("Status");
    expect(serviceText).toContain("Volgende actie");
    expect(serviceText).toContain("Geplande afspraak");
    expect(serviceText).toContain("Nog geen servicedossier.");

    function findNamed(node: unknown, name: string, seen = new Set<unknown>()): El | undefined {
      if (node == null || typeof node !== "object" || seen.has(node)) return undefined;
      seen.add(node);
      if (Array.isArray(node)) {
        for (const item of node) {
          const found = findNamed(item, name, seen);
          if (found) return found;
        }
        return undefined;
      }
      if ("type" in node && "props" in node) {
        const el = node as El;
        if (typeof el.type === "function" && (el.type as { name?: string }).name === name) return el;
        return findNamed(el.props, name, seen);
      }
      for (const value of Object.values(node as Record<string, unknown>)) {
        const found = findNamed(value, name, seen);
        if (found) return found;
      }
      return undefined;
    }
    const serviceBlock = findNamed(raw, "ServiceDossierBlock");
    expect(serviceBlock?.props.bare).toBe(true);
    expect(serviceBlock?.props.newHref).toBe("/dienst-na-verkoop/dossiers/nieuw?project=p1&origin=site");
    expect(serviceBlock?.props.rows).toEqual([]);
    expect(findNamed(raw, "DossierPlanningAppointments")?.props.bare).toBe(true);
    expect(find(tree, (props) => props["data-testid"] === "project-section-raamfiches")).toBeDefined();
    expect(find(bar, (props) => props["data-testid"] === "project-section-raamfiches")).toBeUndefined();
  });

  it("locks only a lost project and still passes the saved material rows", async () => {
    const lost = project();
    lost.status = "VERLOREN";
    const tree = expand(await ProjectScreen({
      project: lost,
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
      raamfiches: {
        status: "missing-file",
        documentId: null,
        layout: "nieuwbouw",
        fiches: [],
        checklist: [],
        materials: [],
      },
    }));
    let materiaal: El | undefined;
    walk(tree, (el) => {
      if (!materiaal && typeof el.type === "function" && (el.type as { name?: string }).name === "Materiaallijst") materiaal = el;
    });
    expect(materiaal?.props.locked).toBe(true);
    expect(materiaal?.props.rows).toEqual([]);
  });

  it("shows project notes full width under Algemeen", async () => {
    const withNotes = project();
    withNotes.projectNotes = "Scharnieren links";
    const tree = expand(await ProjectScreen({
      project: withNotes,
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
    }));
    expect(sectionIdsUnder(find(tree, (props) => props["data-testid"] === "project-column-left"))).toEqual([
      "project-section-bestanden",
      "project-section-positieoverzicht",
    ]);
    const band = find(tree, (props) => props["data-testid"] === "project-notes-band");
    expect(String(band?.props.className)).toContain("bg-white");
    expect(String(band?.props.className)).not.toContain("self-start");
    let notes: El | undefined;
    walk(band, (el) => {
      if (!notes && typeof el.type === "function" && (el.type as { name?: string }).name === "ProjectNotesField") notes = el;
    });
    expect(notes?.props.value).toBe("Scharnieren links");
    const columns = find(tree, (props) => props["data-testid"] === "project-algemeen-columns");
    expect(find(columns, (props) => props["data-testid"] === "project-notes-band")).toBeUndefined();
  });

  it("gives each planning child a stable key", async () => {
    resetHooks();
    const tree = await ProjectScreen({
      project: project(),
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
    });

    function childrenOf(node: unknown): unknown[] {
      if (node == null || typeof node === "boolean") return [];
      if (Array.isArray(node)) return node;
      return [node];
    }

    function isElement(node: unknown): node is El {
      return !!node && typeof node === "object" && "type" in node && "props" in node;
    }

    function descend(node: unknown): El | undefined {
      for (const child of childrenOf(node)) {
        if (!isElement(child)) continue;
        if (child.props["data-testid"] === "project-part-planning") return child;
        if (typeof child.type === "function") {
          const name = (child.type as { name?: string }).name;
          if (name === "ProjectDossierFields" || name === "Block" || name === "CollapsibleBlock" || name === "ProjectSections") {
            if (name === "ProjectDossierFields") resetHooks();
            const found = descend((child.type as (props: unknown) => unknown)(child.props));
            if (found) return found;
            continue;
          }
        }
        const found = descend(child.props.children);
        if (found) return found;
      }
      return undefined;
    }

    const planning = descend(tree);
    const keys = childrenOf(planning?.props.children).filter(isElement).map((child) => child.key);
    expect(keys).toEqual(["planning-heading", "planning"]);
    expect(new Set(keys).size).toBe(keys.length);

    function findDossier(node: unknown): El | undefined {
      for (const child of childrenOf(node)) {
        if (!isElement(child)) continue;
        const name = typeof child.type === "function" ? (child.type as { name?: string }).name : undefined;
        if (name === "ProjectDossierFields") return child;
        if (name === "ProjectSections") {
          const found = findDossier((child.props as { before?: unknown }).before);
          if (found) return found;
        }
        const found = findDossier(child.props.children);
        if (found) return found;
      }
      return undefined;
    }
    const dossier = findDossier(tree);
    resetHooks();
    const rendered = (dossier!.type as (props: unknown) => unknown)(dossier!.props);
    expect(childrenOf((rendered as El).props.children).filter(isElement).map((child) => child.key)).toEqual([
      "algemeen",
      "plaatsing",
    ]);

    const partKeys: Array<string | null> = [];
    function collectParts(node: unknown) {
      for (const child of childrenOf(node)) {
        if (!isElement(child)) continue;
        const id = child.props["data-testid"];
        if (id === "project-part-plaatsing" || id === "project-part-planning" || id === "project-part-service") partKeys.push(child.key);
        if (typeof child.type === "function") {
          const name = (child.type as { name?: string }).name;
          if (name === "Block" || name === "CollapsibleBlock") {
            collectParts((child.type as (props: unknown) => unknown)(child.props));
            continue;
          }
        }
        collectParts(child.props.children);
      }
    }
    collectParts(rendered);
    expect(partKeys).toEqual(["placement", "planning-part", "service"]);
  });

  it("keeps the project fields in one bar and Algemeen in four columns", async () => {
    const sample = project();
    sample.name = "Ramen";
    sample.customerName = "Klant";
    sample.contactName = "Contact";
    sample.projectLeader = "Leider";
    sample.seller = "Verkoper";
    sample.projectGroup = "NIEUWBOUW";
    sample.priceRequestDate = "2026-12-01";
    sample.projectRemark = "Opmerking dossier";
    sample.checkIn = "Poort links";
    sample.hasScreens = true;
    sample.hasShutters = true;
    sample.quotes = [{ id: "q1", pdfId: "pdf-1", name: "Offerte.pdf", date: "2026-12-02", gross: 1500, won: false }];
    const tree = expand(await ProjectScreen({
      project: sample,
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
    }));

    const bar = find(tree, (props) => props["data-testid"] === "project-overview-bar");
    const fields: string[] = [];
    walk(bar, (el) => {
      const field = el.props["data-field"];
      if (typeof field === "string") fields.push(field);
      if (typeof el.type === "function" && (el.type as { name?: string }).name === "CheckInField") fields.push("check-in");
    });
    expect(fields).toEqual(expect.arrayContaining([
      "name",
      "customer",
      "contact",
      "project-leader",
      "seller",
      "type",
      "price-request-date",
      "remark",
      "check-in",
      "quote",
      "quote-date-q1",
      "gross-total",
    ]));
    expect(textOf(bar)).toContain("Offerte.pdf");
    expect(textOf(bar)).toContain("2026-12-02");
    expect(textOf(bar)).toContain("Opmerking dossier");
    const barClasses: string[] = [];
    walk(bar, (el) => {
      if (typeof el.props.className === "string") barClasses.push(el.props.className);
    });
    const barClass = barClasses.join(" ");
    expect(barClass).not.toContain("self-start");
    expect(barClass).not.toContain("bg-[hsl(215_14%_84%)]");
    expect(find(bar, (props) => props["data-testid"] === "project-section-raamfiches")).toBeUndefined();
    expect(find(bar, (props) => props["data-testid"] === "project-execution-bar")).toBeUndefined();

    const columns = find(tree, (props) => props["data-testid"] === "project-algemeen-columns");
    expect(String(columns?.props.className)).toContain("lg:grid-cols-4");
    expect(String(columns?.props.className)).toContain("tilo-cells");
    expect(String(columns?.props.className)).not.toContain("bg-[hsl(215_14%_84%)]");
    expect(String(columns?.props.className)).not.toContain("self-start");
    const columnChildren = (Array.isArray(columns?.props.children) ? columns?.props.children : [columns?.props.children]).filter((child) => child && typeof child === "object" && "props" in child) as El[];
    expect(columnChildren.map((child) => child.props["data-testid"])).toEqual([
      "project-column-ramen",
      "project-hardware",
      "project-shading",
      "project-technical",
    ]);
    let ramen: El | undefined;
    walk(find(columns, (props) => props["data-testid"] === "project-column-ramen"), (el) => {
      if (!ramen && typeof el.type === "function" && (el.type as { name?: string }).name === "ProjectSpecFields") ramen = el;
    });
    expect(ramen?.props).toEqual(expect.objectContaining({
      measurementDate: null,
      series: [],
      frameColor: null,
      glass: null,
      glassDelivery: null,
    }));
    const hardwareFields: string[] = [];
    walk(find(columns, (props) => props["data-testid"] === "project-hardware"), (el) => {
      const field = el.props["data-field"];
      if (typeof field === "string") hardwareFields.push(field);
    });
    expect(hardwareFields).toEqual(expect.arrayContaining(["handle", "pull", "cylinder", "sliding-handle", "sliding-button"]));
    const shadingFields: string[] = [];
    walk(find(columns, (props) => props["data-testid"] === "project-shading"), (el) => {
      const field = el.props["data-field"];
      if (typeof field === "string") shadingFields.push(field);
    });
    expect(shadingFields).toEqual(expect.arrayContaining([
      "has-screens",
      "screen-fabric",
      "screen-motor",
      "screen-brand",
      "has-shutters",
      "shutter-slat",
      "shutter-motor",
      "shutter-brand",
    ]));
    expect(find(find(columns, (props) => props["data-testid"] === "project-shading"), (props) => props["data-testid"] === "project-screens")).toBeDefined();
    expect(find(find(columns, (props) => props["data-testid"] === "project-shading"), (props) => props["data-testid"] === "project-shutters")).toBeDefined();
    const technicalFields: string[] = [];
    walk(find(columns, (props) => props["data-testid"] === "project-technical"), (el) => {
      const field = el.props["data-field"];
      if (typeof field === "string") technicalFields.push(field);
    });
    expect(technicalFields).toEqual(expect.arrayContaining(["tech-epb", "tech-acoustics", "tech-spec"]));
    expect(find(tree, (props) => props["data-testid"] === "project-execution-bar")).toBeDefined();
    expect(find(tree, (props) => props["data-testid"] === "project-section-raamfiches")).toBeDefined();
  });

  it("shows the remark copied onto the project in the dossier card", async () => {
    const copied = project();
    copied.projectRemark = "Dorpel links";
    const tree = expand(await ProjectScreen({
      project: copied,
      tasks: [],
      assignees: [],
      currentUserId: "user-1",
    }));
    const remark = find(tree, (props) => props["data-testid"] === "project-remark");
    expect(remark?.props["data-empty"]).toBe("false");
    expect(textOf(remark)).toContain("Dorpel links");
    expect(textOf(remark)).toContain("remark");
    const identity = find(tree, (props) => props["data-testid"] === "project-identity");
    expect(textOf(identity)).toContain("Dorpel links");
  });
});
