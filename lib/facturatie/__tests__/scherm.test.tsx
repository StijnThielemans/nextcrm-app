import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;
import { FacturatieBlok, FacturatieScherm } from "@/components/facturatie/FacturatieScherm";
import getFacturatieMenuItem from "@/app/[locale]/(routes)/components/menu-items/Facturatie";
import {
  FACTURATIE_SCHERMEN,
  LEGE_BEDRAG,
  OUDERDOM_EMMERS,
  STATUS_TEGELS,
} from "@/lib/facturatie/scherm";

jest.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

const bedrag = /€|\b\d+[.,]\d{2}\b/;

function html(node: React.ReactElement) {
  return renderToStaticMarkup(node);
}

describe("Facturatie zoals Exact", () => {
  it("zet Exact-schermen in het menu, met Overzicht alleen op het eigen adres", () => {
    const item = getFacturatieMenuItem();
    expect(item.title).toBe("Facturatie");
    expect(item.items?.map((entry) => [entry.title, entry.url, entry.exact ?? false])).toEqual([
      ["Overzicht", "/facturatie", true],
      ["Aanmaken", "/facturatie/aanmaken", false],
      ["Afdrukken", "/facturatie/afdrukken", false],
      ["Historie", "/facturatie/historie", false],
      ["Openstaande posten", "/facturatie/openstaand", false],
      ["Ouderdomsanalyse", "/facturatie/ouderdom", false],
    ]);
  });

  it("toont factuur, klant, datum, openstaand, betaald en vervallen zonder bedragen", () => {
    const page = html(<FacturatieScherm stap="openstaand" />);
    expect(page).toContain("Factuur");
    expect(page).toContain("Klant");
    expect(page).toContain("Datum");
    expect(page).toContain("Openstaand");
    expect(page).toContain("Betaald");
    expect(page).toContain("Vervallen");
    expect(page).toContain("Achterstallig");
    expect(page).not.toMatch(bedrag);
    expect(page.match(new RegExp(LEGE_BEDRAG, "g"))!.length).toBeGreaterThan(0);

    for (const scherm of FACTURATIE_SCHERMEN) {
      const view = html(<FacturatieScherm stap={scherm.id} />);
      expect(view).not.toMatch(bedrag);
      expect(view).toContain(scherm.pad.replaceAll(">", "&gt;"));
    }
  });

  it("zet hetzelfde lege blok op een project en een servicedossier", () => {
    const blok = html(<FacturatieBlok scope={{ soort: "project", naam: "1000000126" }} />);
    expect(blok).toContain('data-testid="facturatie-blok"');
    expect(blok).toContain("1000000126");
    expect(blok).toContain("Nog geen conceptfacturen");
    for (const tegel of STATUS_TEGELS) expect(blok).toContain(tegel.label);
    expect(blok).not.toMatch(bedrag);

    const dienst = html(<FacturatieBlok scope={{ soort: "dienst-na-verkoop", naam: "DNV-1" }} />);
    expect(dienst).toContain("dossier DNV-1");
    expect(dienst).not.toMatch(bedrag);
  });

  it("houdt de ouderdomsemmers en de factuurflow leeg", () => {
    const page = html(<FacturatieScherm stap="ouderdom" />);
    for (const emmer of OUDERDOM_EMMERS) expect(page).toContain(emmer);
    const aanmaken = html(<FacturatieScherm stap="aanmaken" />);
    expect(aanmaken).toContain("Besteld door");
    expect(aanmaken).toContain("Factuur voor");
    expect(html(<FacturatieScherm stap="aanmaken" actie="opslaan" />)).toContain("Nog niet opgeslagen");
    expect(html(<FacturatieScherm stap="afdrukken" />)).toContain("Peppol");
  });
});
