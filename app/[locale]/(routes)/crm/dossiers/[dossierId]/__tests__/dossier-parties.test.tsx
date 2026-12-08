import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DossierDetail } from "@/lib/sales/service";

(global as unknown as { React: typeof React }).React = React;

jest.mock("next-intl", () => ({
  useTranslations: () => {
    const t = (key: string, values?: Record<string, string>) => (
      key === "lostReasonLine" ? `lost:${values?.reason ?? ""}` : key
    );
    t.has = () => false;
    return t;
  },
}));

jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

jest.mock("@/actions/crm/projectleiding/calculatie", () => ({
  uploadCalculatieOverzichtAction: jest.fn(),
}));
jest.mock("@/actions/crm/sales/actions", () => ({
  addChannelAction: jest.fn(),
  attachOffertePdfAction: jest.fn(),
  changeStatusAction: jest.fn(),
  createProjectAction: jest.fn(),
  reopenDossierAction: jest.fn(),
  setProjectleidingActionAction: jest.fn(),
  setDossierRemarkAction: jest.fn(),
  deleteOfferteAction: jest.fn(),
  markSentAction: jest.fn(),
  setQuoteWonAction: jest.fn(),
  createFollowUpTaskAction: jest.fn(),
  updateFollowUpTaskStatusAction: jest.fn(),
}));

jest.mock("@/components/crm/lost-cry", () => ({ playLostCry: jest.fn() }));
jest.mock("@/components/crm/win-confetti", () => ({ playWinConfetti: jest.fn() }));
jest.mock("../QuotePositionsSection", () => ({
  QuotePositionsSection: () => React.createElement("div", { "data-testid": "quote-positions" }),
}));
jest.mock("../DossierFiles", () => ({
  DossierFiles: () => React.createElement("div", { "data-testid": "dossier-files" }),
}));

import { DossierPanel } from "../DossierPanel";

function dossier(patch: Partial<DossierDetail> = {}): DossierDetail {
  return {
    id: "d9",
    number: "OFF-2026-0009",
    name: "Ramen Guller",
    status: "IN_BEHANDELING",
    description: null,
    notes: null,
    remark: null,
    nextStep: null,
    requestDate: "2026-03-01",
    priceRequestDate: "2026-03-02",
    projectGroup: null,
    architectName: "Studio Nul",
    architectExternalId: "A-1",
    followUpDate: null,
    channel: null,
    lostReason: null,
    projectStreet: "Werfweg 2",
    projectPostalCode: null,
    projectCity: "Gent",
    projectCountry: null,
    projectAddress: "Werfweg 2, Gent",
    terminal: false,
    customer: {
      id: "c1",
      name: "Ikender Guller",
      email: "ikender@example.com",
      phone: "03 000 00 00",
      mobile: null,
      vat: "",
      vatChoice: null,
      address: "Kerkstraat 1, 2000 Antwerpen",
      street: "Kerkstraat 1",
      postalCode: "2000",
      city: "Antwerpen",
      country: null,
      role: null,
    },
    documents: [],
    seller: "Saerens Evi",
    channels: [{ id: "ch1", channel: "PHONE", at: "2026-03-03", note: null, original: true, seller: "Saerens Evi" }],
    families: [],
    customerQuotes: [],
    sends: [],
    acceptedQuote: null,
    wonQuotes: [],
    executionProjectNumber: null,
    projectCreated: false,
    projectleidingAction: false,
    werffotoOfferteUsed: false,
    raamstudioUsed: false,
    ...patch,
  };
}

function html(value: DossierDetail) {
  return renderToStaticMarkup(
    <DossierPanel
      dossier={value}
      tasks={[]}
      assignees={[{ id: "u1", name: "Saerens Evi" }]}
      currentUserId="u1"
      appointments={[]}
    />,
  );
}

describe("offertedossier cards", () => {
  it("puts customer, dossier, follow-up, tasks and appointments in one three-column frame", () => {
    const page = html(dossier());
    const parties = page.indexOf('data-testid="dossier-parties"');
    const files = page.indexOf('data-testid="dossier-files"');
    expect(parties).toBeGreaterThan(-1);
    expect(files).toBeGreaterThan(parties);
    const frame = page.slice(parties, files);
    expect(frame).toContain("xl:grid-cols-3");
    expect(frame).toContain("grid-cols-1");
    expect(frame).toContain("groupProject");
    expect(frame).toContain("customerAddress");
    expect(frame).toContain("siteAddress");
    expect(frame).toContain("tabs.facturatie");
    expect(frame).toContain("tabs.contact");
    expect(frame).toContain("followUp");
    expect(frame).toContain("followUpTasks");
    expect(frame).toContain("Afspraken");
    expect(frame).toContain('data-testid="follow-up-tasks"');
    expect(frame).toContain('data-testid="dossier-appointments"');
    expect(page).not.toContain("customerAndDossier");
    expect(frame).not.toContain('data-field="project-leader"');
    expect(frame).not.toContain('data-field="check-in"');
    expect(frame).toContain("Ikender Guller");
    expect(frame).toContain("Saerens Evi");
    expect(frame).toContain("Studio Nul (A-1)");
    expect(frame).toContain("OFF-2026-0009");
    expect(frame).toContain("https://www.google.com/maps/search/?api=1&amp;query=Kerkstraat%201%2C%202000%2C%20Antwerpen");
    expect(frame).toContain('data-field="customer-country" data-empty="true"');
    expect(frame).toContain('data-field="customer-mobile" data-empty="true"');
    expect(frame).toContain('data-field="site-postal" data-empty="true"');
    expect(frame).toContain("—");
    expect(frame).toContain('data-testid="projectleiding-action"');
    const remark = frame.indexOf('data-field="remark"');
    const action = frame.indexOf('data-testid="projectleiding-action"');
    expect(remark).toBeGreaterThan(-1);
    expect(action).toBeGreaterThan(remark);
    const area = frame.slice(frame.lastIndexOf("<div", remark), action);
    expect(area).toContain('data-testid="dossier-remark"');
    expect(area).toContain("grid-cols-1");
    expect(area).toContain("md:grid-cols-[11rem_minmax(0,1fr)]");
    expect(area).toContain("<textarea");
    expect(area).toContain("text-base");
    expect(area).toContain('aria-label="remark"');
    expect(page.indexOf('data-testid="dossier-files"')).toBeGreaterThan(frame.length);

    const lower = page.indexOf('data-testid="dossier-lower"');
    const filesAt = page.indexOf('data-testid="dossier-files"');
    const positionsAt = page.indexOf('data-testid="quote-positions"');
    expect(lower).toBeGreaterThan(parties);
    expect(filesAt).toBeGreaterThan(lower);
    expect(positionsAt).toBeGreaterThan(filesAt);
    const lowerTag = page.slice(Math.max(0, lower - 160), lower + 40);
    expect(lowerTag).toContain("grid-cols-1");
    expect(lowerTag).toContain("md:grid-cols-2");
    expect(page.slice(filesAt, positionsAt)).not.toContain("col-span-2");
    const pane = page.indexOf('data-testid="dossier-positions-pane"');
    expect(pane).toBeGreaterThan(filesAt);
    expect(pane).toBeLessThan(positionsAt);
    const paneTag = page.slice(Math.max(0, pane - 80), positionsAt);
    expect(paneTag).toContain("self-stretch");
    expect(paneTag).toContain("md:absolute");
    expect(paneTag).toContain("md:overflow-y-auto");
  });

  it("keeps a lost dossier on Verloren", () => {
    const page = html(dossier({
      number: "OFF-2026-0014",
      status: "VERLOREN",
      terminal: true,
      lostReason: "Prijs",
      remark: "Dorpel links",
    }));
    expect(page).toContain("OFF-2026-0014");
    expect(page).toContain('data-step="VERLOREN"');
    expect(page).toContain("steps.VERLOREN");
    expect(page).toContain("lost:Prijs");
    expect(page).not.toContain('data-testid="edit-dossier-project"');
    expect(page).toContain('data-testid="dossier-remark"');
    expect(page).not.toContain("<textarea");
    expect(page).toContain("Dorpel links");
  });
});
