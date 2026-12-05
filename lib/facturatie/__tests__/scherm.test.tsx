import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;
import { FacturatieBlok, FacturatieScherm } from "@/components/facturatie/FacturatieScherm";
import getFacturatieMenuItem from "@/app/[locale]/(routes)/components/menu-items/Facturatie";
import {
  FACTURATIE_SCHERMEN,
  OUDERDOM_EMMERS,
  STATUS_TEGELS,
} from "@/lib/facturatie/scherm";
import { bedrag, euro, inclCent, tegelCent, VOORBEELD_FACTUREN } from "@/lib/facturatie/voorbeelden";

jest.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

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

  it("toont voorbeeldfacturen met klant, datum, regels en bedragen", () => {
    const open = html(<FacturatieScherm stap="openstaand" />);
    expect(open).toContain("Voorbeeldklant De Linde");
    expect(open).toContain("Voorbeeldklant Hofstraat");
    expect(open).toContain("12-11-2026");
    expect(open).toContain("Glas helder");
    expect(open).toContain(bedrag(inclCent(VOORBEELD_FACTUREN[1])));
    expect(open).not.toContain("Voorbeeldklant Parkzicht");
    expect(open).toContain("Geen echte boeking");

    const betaald = html(<FacturatieScherm stap="betaald" />);
    expect(betaald).toContain("Voorbeeldklant Parkzicht");
    expect(betaald).toContain("Onderhoud draai-kiep");
    expect(betaald).toContain(bedrag(inclCent(VOORBEELD_FACTUREN[3])));

    const vervallen = html(<FacturatieScherm stap="vervallen" />);
    expect(vervallen).toContain("64 dagen");
    expect(vervallen).toContain("Schuifraam");

    const totalen = tegelCent();
    const overzicht = html(<FacturatieScherm stap="overzicht" />);
    expect(overzicht).toContain(euro(totalen.openstaand));
    expect(overzicht).toContain(euro(totalen.betaald));
    expect(overzicht).toContain(euro(totalen.vervallen));
    expect(overzicht).toContain("Chassis voorgevel");

    for (const scherm of FACTURATIE_SCHERMEN) {
      expect(html(<FacturatieScherm stap={scherm.id} />)).toContain("Geen echte boeking");
    }
  });

  it("zet hetzelfde gevulde voorbeeld op een project en een servicedossier", () => {
    const blok = html(<FacturatieBlok scope={{ soort: "project", naam: "1000000126" }} />);
    expect(blok).toContain('data-testid="facturatie-blok"');
    expect(blok).toContain("1000000126");
    expect(blok).toContain("data-testid=\"facturatie-regel\"");
    expect(blok).toContain("Voorbeeldklant Ramenshop");
    expect(blok).toContain(euro(tegelCent().openstaand));
    for (const tegel of STATUS_TEGELS) expect(blok).toContain(tegel.label);

    const dienst = html(<FacturatieBlok scope={{ soort: "dienst-na-verkoop", naam: "DNV-1" }} />);
    expect(dienst).toContain("dossier DNV-1");
    expect(dienst).toContain("Plaatsing");
    expect(dienst).toContain("Geen echte boeking");
  });

  it("vult aanmaken, afdrukken en de ouderdom met het voorbeeld", () => {
    const page = html(<FacturatieScherm stap="ouderdom" />);
    for (const emmer of OUDERDOM_EMMERS) expect(page).toContain(emmer);
    expect(page).toContain(euro(tegelCent().vervallen));
    const aanmaken = html(<FacturatieScherm stap="aanmaken" />);
    expect(aanmaken).toContain("Voorbeeldklant Ramenshop");
    expect(aanmaken).toContain("value=\"1.250,00\"");
    expect(aanmaken).toContain("Chassis voorgevel");
    expect(html(<FacturatieScherm stap="aanmaken" actie="opslaan" />)).toContain("Nog niet opgeslagen");
    expect(html(<FacturatieScherm stap="afdrukken" />)).toContain("Peppol");
    expect(html(<FacturatieScherm stap="afdrukken" />)).toContain("VOORBEELD-CONCEPT");
  });

  it("zet een concept uit de vordering klaar ter controle, zonder Exact en zonder het voorbeeld te wijzigen", () => {
    const concept = {
      id: "vord-1",
      nummer: "VORD-1000000126",
      klant: "Ramenshop",
      contact: "Ramenshop",
      datum: "2026-12-05",
      vervaldatum: "2027-01-04",
      omschrijving: "Vordering 1000000126",
      referentie: "1000000126",
      valuta: "EUR" as const,
      conditie: "30 dagen",
      status: "Concept" as const,
      uitvoer: "Nog niet verzonden",
      betaaldOp: null,
      vervallenDagen: null,
      laatsteHerinnering: null,
      volgendeHerinnering: null,
      regels: [{
        artikel: "L1",
        omschrijving: "0.1 Raam · 40%",
        aantal: 1,
        eenheid: "st",
        nettoprijsCent: 171445,
        korting: 0,
        btw: "21%",
      }],
      herkomst: "vordering" as const,
      vastBedragCent: 171445,
    };
    const overzicht = html(<FacturatieScherm stap="overzicht" concepten={[concept]} />);
    expect(overzicht).toContain("Voorbeeldklant Ramenshop");
    expect(overzicht).toContain('data-testid="facturatie-concept"');
    expect(overzicht).toContain("VORD-1000000126");
    expect(overzicht).toContain(bedrag(171445));
    expect(overzicht).toContain("Geen echte boeking");

    const openstaand = html(<FacturatieScherm stap="openstaand" concepten={[concept]} />);
    expect(openstaand).not.toContain("VORD-1000000126");

    const aanmaken = html(<FacturatieScherm stap="aanmaken" concepten={[concept]} openFactuurId="vord-1" />);
    expect(aanmaken).toContain("0.1 Raam · 40%");
    expect(aanmaken).toContain("Klaar ter controle");
    expect(aanmaken).toContain('data-bedrag="vordering"');
    expect(aanmaken).not.toContain("Voorbeeld van een concept");
  });
});
