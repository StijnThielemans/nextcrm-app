import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import { NacalculatieBlok } from "../Nacalculatie";
import { bouwNacalculatie } from "@/lib/projectleiding/nacalculatie";
import { parseCalculatieOverzicht } from "@/lib/projectleiding/calculatie-overzicht";

(global as unknown as { React: typeof React }).React = React;

jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
}));
jest.mock("@/actions/crm/projectleiding/calculatie", () => ({
  uploadCalculatieOverzichtAction: jest.fn(),
}));

const REAL = "/cursor/stores/bc-e15f01a0-fac8-4c57-88b5-f55053b857fc/uploads/Calculatie Overzicht Brehmen-Claes-Vernieuwbouw van de 8_12_2026.docx";

describe("nacalculatie op het project", () => {
  const bytes = fs.existsSync(REAL) ? fs.readFileSync(REAL) : null;
  const itReal = bytes ? it : it.skip;

  itReal("toont de gelezen cijfers en de uitvoering, zonder een verzonnen uurprijs", () => {
    const overzicht = parseCalculatieOverzicht(bytes as Buffer);
    const view = bouwNacalculatie({
      overzicht: overzicht ? { ...overzicht, bestand: "Calculatie Overzicht Brehmen-Claes.docx" } : null,
      bevestigingen: [
        { id: "o1", name: "bevestiging.pdf", pdfPrice: "1000.00" },
        { id: "o2", name: "zonder-prijs.pdf", pdfPrice: null },
      ],
      minuten: 90,
      openInklok: false,
    });
    const html = renderToStaticMarkup(
      <NacalculatieBlok dossierId="p1" locked={false} modus="project" view={view} />,
    );
    expect(html).toContain('data-testid="project-nacalculatie"');
    expect(html).toContain('data-rendabel="ja"');
    expect(html).toContain("Rendabel");
    expect(html).toContain("Brehmen-Claes-Vernieuwbouw");
    expect(html).toContain("ERPLUS CALC");
    expect(html).toContain("30.565,05");
    expect(html).toContain("47.681,49");
    expect(html).toContain("36.906,41");
    expect(html).toContain("8.305,91");
    expect(html).toContain("7.647,34");
    expect(html).toContain("1.385,69");
    expect(html).toContain("57.149,85");
    expect(html).toContain("375,03");
    expect(html).toContain("€ 111.770,23");
    expect(html).toContain("235,73 h");
    expect(html).toContain("Prijs: 26 €/h");
    expect(html).toContain("132,55 h");
    expect(html).toContain("215,86 h");
    expect(html).toContain("Montage op de werf");
    expect(html).toContain("Montage 02");
    expect(html).toContain("584,14 u");
    expect(html).toContain("159.077,26");
    expect(html).toContain("€ 1.000,00");
    expect(html).toContain("geen prijs excl. btw");
    expect(html).toContain("1 u 30");
    expect(html).toContain("Geen uurprijs");
    expect(html).not.toContain("26 €/h · verkoop");
    const kolommen = openingTag(html, "nacalculatie-kolommen");
    expect(kolommen).toContain("grid");
    expect(kolommen).toContain("grid-cols-1");
    expect(kolommen).toContain("md:grid-cols-2");
    expect(html.indexOf('data-testid="nacalculatie-offerte"')).toBeGreaterThan(html.indexOf('data-testid="nacalculatie-kolommen"'));
    expect(html.indexOf('data-testid="nacalculatie-uitvoering"')).toBeGreaterThan(html.indexOf('data-testid="nacalculatie-offerte"'));
    expect(html).toContain('data-testid="calculatie-upload"');
  });

  it("zet offerte en uitvoering naast elkaar vanaf het md-breekpunt", () => {
    const view = bouwNacalculatie({
      overzicht: null,
      bevestigingen: [{ id: "o1", name: "bevestiging.pdf", pdfPrice: "1000.00" }],
      minuten: 90,
      openInklok: false,
    });
    const html = renderToStaticMarkup(
      <NacalculatieBlok dossierId="p1" locked={false} modus="project" view={view} />,
    );
    const kolommen = openingTag(html, "nacalculatie-kolommen");
    expect(kolommen).toContain('data-layout="naast-elkaar"');
    expect(kolommen).toContain("grid-cols-1");
    expect(kolommen).toContain("md:grid-cols-2");
    expect(kolommen).not.toContain("flex-col");
    const gridAt = html.indexOf('data-testid="nacalculatie-kolommen"');
    const offerteAt = html.indexOf('data-testid="nacalculatie-offerte"');
    const uitvoeringAt = html.indexOf('data-testid="nacalculatie-uitvoering"');
    expect(gridAt).toBeGreaterThan(-1);
    expect(offerteAt).toBeGreaterThan(gridAt);
    expect(uitvoeringAt).toBeGreaterThan(offerteAt);
    expect(html).toContain('data-testid="calculatie-upload"');
    expect(html).toContain("€ 1.000,00");
    expect(html).toContain("1 u 30");
    expect(html).toContain('data-testid="nacalculatie-leeg"');
  });

  it("toont het bedrag van een bestelling in de rij van haar kostcategorie", () => {
    const view = bouwNacalculatie({
      overzicht: {
        projectnaam: null,
        bron: null,
        materiaal: [
          { naam: "Profielen", toelichting: null, netto: { tekst: "10,00", centen: 1000 }, verkoop: null, teltMee: false },
          { naam: "Totaal Profielen", toelichting: null, netto: { tekst: "36.906,41", centen: 3690641 }, verkoop: null, teltMee: true },
          { naam: "Beslag", toelichting: null, netto: { tekst: "8.305,91", centen: 830591 }, verkoop: null, teltMee: true },
        ],
        materiaalNettoCenten: 3690641 + 830591,
        uren: { productie: null, montage: null, werf: null },
        urenHonderdsten: null,
        verkoopTotaal: null,
      },
      bevestigingen: [],
      bestellingen: [
        { id: "b", name: "beslag.pdf", pdfPrice: "1250.00", costCategory: "beslag" },
        { id: "oud", name: "oud.pdf", pdfPrice: "9.00", costCategory: null },
      ],
      minuten: null,
      openInklok: false,
    });
    const html = renderToStaticMarkup(
      <NacalculatieBlok dossierId="p1" locked={false} modus="project" view={view} />,
    );
    const beslag = categoryRow(html, "beslag");
    const profielen = categoryRow(html, "profielen");
    expect(beslag).toContain("€ 1.250,00");
    expect(beslag).toContain("€ 8.305,91");
    expect(beslag).toContain('data-layout="naast-elkaar"');
    expect(profielen).toContain("€ 36.906,41");
    expect(profielen).not.toContain("€ 1.250,00");
    expect(profielen).toContain("geen bestelling");
    expect(html).toContain('data-testid="nacalculatie-zonder-categorie"');
    expect(html).toContain("oud.pdf");
    expect(html.indexOf('data-testid="nacalculatie-vergelijk"')).toBeGreaterThan(html.indexOf('data-testid="nacalculatie-uitvoering"'));
  });
});

function categoryRow(html: string, categorie: string) {
  const marker = `data-categorie="${categorie}"`;
  const start = html.indexOf(marker);
  const next = html.indexOf('data-testid="nacalculatie-categorie"', start + marker.length);
  return html.slice(start, next === -1 ? undefined : next);
}

function openingTag(html: string, testId: string) {
  const marker = `data-testid="${testId}"`;
  const at = html.indexOf(marker);
  const start = html.lastIndexOf("<", at);
  const end = html.indexOf(">", at);
  return html.slice(start, end + 1);
}
