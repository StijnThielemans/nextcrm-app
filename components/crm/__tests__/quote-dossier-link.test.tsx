import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import en from "@/locales/en.json";
import fr from "@/locales/fr.json";
import nl from "@/locales/nl.json";
import type { RaamstudioDossierOpen } from "@/lib/raamstudio/dossier-plans";
import type { WerffotoWorkspace } from "@/lib/projectleiding/werffoto-data";

(global as unknown as { React: typeof React }).React = React;

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => (key === "backToDossier" ? "Naar het offertedossier" : key),
}));

jest.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

jest.mock("@/actions/crm/raamstudio/actions", () => ({
  saveRaamstudioExportPdfAction: jest.fn(),
  saveRaamstudioProjectAction: jest.fn(),
}));

jest.mock("@/actions/crm/projectleiding/werffotos", () => ({
  saveWerffotoNumberingAction: jest.fn(),
  saveWerffotoPdfAction: jest.fn(),
  suggestWerffotoOpeningAction: jest.fn(),
  saveRenovationCalculatieAction: jest.fn(),
}));

import { QuoteDossierLink } from "@/components/crm/QuoteDossierLink";
import { RaamstudioWorkspace } from "@/app/[locale]/(routes)/crm/raamstudio/RaamstudioWorkspace";
import { OfferteRenovation } from "@/app/[locale]/(routes)/crm/dossiers/[dossierId]/werffotos/OfferteRenovation";
import { WerffotoNumbering } from "@/app/[locale]/(routes)/projectleiding/werffotos/[projectId]/WerffotoNumbering";

function html(node: React.ReactElement) {
  return renderToStaticMarkup(node);
}

function hrefs(page: string): string[] {
  return [...page.matchAll(/href="([^"]*)"/g)].map((match) => match[1] ?? "");
}

function dossier(overrides: Partial<RaamstudioDossierOpen> = {}): RaamstudioDossierOpen {
  return {
    id: "dossier-off-2026-0006",
    number: "OFF-2026-0006",
    name: "Keuken",
    customer: "Janssen",
    siteAddress: "",
    contact: "",
    seller: null,
    projectGroup: null,
    status: null,
    executionProjectNumber: null,
    locked: false,
    plans: [],
    photoNumbers: [],
    ...overrides,
  };
}

function photos(scope: "offerte" | "projectleiding"): WerffotoWorkspace {
  return {
    id: "dossier-off-2026-0006",
    projectNumber: scope === "projectleiding" ? "1000000126" : null,
    dossierNumber: "OFF-2026-0006",
    name: "Keuken",
    customer: "Janssen",
    floorCode: "0",
    nextNumber: "0.1",
    photos: [],
    photoScope: scope,
    projectNumbers: [],
    renovation: scope === "offerte" ? { measures: [], labels: [] } : null,
  };
}

describe("quote dossier link", () => {
  it("opens that dossier and stays tappable on a phone", () => {
    const page = html(<QuoteDossierLink dossierId=" dossier-off-2026-0006 " number="0006" pin />);
    expect(hrefs(page)).toEqual(["/crm/dossiers/dossier-off-2026-0006"]);
    expect(page).toContain("Naar het offertedossier");
    expect(page).toContain("0006");
    expect(page).toContain("min-h-11");
    expect(page).toContain("max-md:sticky");
    expect(page).not.toContain("raamstudio");
    expect(html(<QuoteDossierLink dossierId="" />)).toBe("");
    expect(html(<QuoteDossierLink dossierId="a/b" />)).toBe("");
    expect(html(<QuoteDossierLink dossierId="a?b" />)).toBe("");
  });

  it("uses Dutch, French and English for the new label", () => {
    expect(nl.Sales.backToDossier).toBe("Naar het offertedossier");
    expect(fr.Sales.backToDossier).toBe("Vers le dossier d'offre");
    expect(en.Sales.backToDossier).toBe("Back to the quote dossier");
  });

  it("keeps the link in the RaamStudio header for every step", () => {
    const page = html(<RaamstudioWorkspace dossier={dossier()} />);
    const header = page.slice(page.indexOf('data-testid="raamstudio-header"'), page.indexOf('data-testid="raamstudio-plan-view"'));
    expect(hrefs(header)).toContain("/crm/dossiers/dossier-off-2026-0006");
    expect(header).toContain("max-md:sticky");
    expect(header).toContain('data-testid="raamstudio-dossier-selected"');
    expect(header).toContain("0006");
    for (const step of ["tekeningen", "grondplan", "gevels", "maten", "raaminfo"]) {
      expect(header).toContain(`data-testid="raamstudio-step-${step}"`);
    }
  });

  it("keeps the same dossier link above renovation numbering, measures and window info", () => {
    const page = html(<OfferteRenovation workspace={photos("offerte")} />);
    const linkAt = page.indexOf('data-testid="werffoto-dossier-link"');
    const numberingAt = page.indexOf('data-testid="werffoto-numbering"');
    expect(linkAt).toBeGreaterThan(-1);
    expect(numberingAt).toBeGreaterThan(linkAt);
    expect(hrefs(page.slice(0, numberingAt))).toEqual(["/crm/dossiers/dossier-off-2026-0006"]);
    expect(page.slice(numberingAt)).not.toContain('data-testid="werffoto-dossier-link"');
    expect(page).toContain('data-testid="renovation-step-Nummeren"');
    expect(page).toContain('data-testid="renovation-step-Maten"');
    expect(page).toContain('data-testid="renovation-step-Raaminfo"');
    expect(page).toContain("max-md:sticky");
  });

  it("opens the quote dossier from site-photo numbering and keeps a project return on a project", () => {
    const offerte = html(<WerffotoNumbering workspace={{ ...photos("offerte"), renovation: null }} />);
    expect(hrefs(offerte)).toContain("/crm/dossiers/dossier-off-2026-0006");
    expect(offerte).toContain('data-testid="werffoto-dossier-link"');
    expect(offerte).toContain('data-testid="werffoto-pdf"');

    const project = html(
      <WerffotoNumbering
        workspace={photos("projectleiding")}
        returnHref="/projectleiding/projecten/dossier-off-2026-0006"
        returnLabel="Project"
      />,
    );
    expect(project).not.toContain('data-testid="werffoto-dossier-link"');
    expect(hrefs(project)).toContain("/projectleiding/projecten/dossier-off-2026-0006");
    expect(project).toContain("Project");
  });
});
