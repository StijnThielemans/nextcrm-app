import { bestellingenUitDocumenten, bevestigingenUitDocumenten, bouwNacalculatie, prijsCenten } from "../nacalculatie";
import type { CalculatieMateriaal, CalculatieOverzicht } from "../calculatie-overzicht";

const overzicht: CalculatieOverzicht = {
  projectnaam: "Brehmen-Claes-Vernieuwbouw",
  bron: "ERPLUS CALC",
  materiaal: [],
  materiaalNettoCenten: 11177023,
  uren: {
    productie: null,
    montage: null,
    werf: null,
  },
  urenHonderdsten: 58414,
  verkoopTotaal: { tekst: "159.077,26", centen: 15907726 },
};

describe("nacalculatie", () => {
  it("telt alleen de prijs excl. btw van orderbevestigingen", () => {
    expect(prijsCenten("1250.00")).toBe(125000);
    expect(prijsCenten("12,50")).toBeNull();
    expect(prijsCenten(null)).toBeNull();
    const gekozen = bevestigingenUitDocumenten([
      { id: "b", name: "bestelling.pdf", category: "BESTELLINGEN", pdfPrice: "10.00" },
      { id: "o", name: "bevestiging.pdf", category: "ORDERBEVESTIGING", pdfPrice: "1250.00" },
      { id: "leeg", name: "zonder.pdf", category: "ORDERBEVESTIGING", pdfPrice: null },
      { id: "bon", name: "bon.pdf", category: "LEVERBONNEN", pdfPrice: "80.00" },
    ]);
    const view = bouwNacalculatie({
      overzicht,
      bevestigingen: gekozen,
      minuten: 120,
      openInklok: false,
    });
    expect(view.bevestigingen.map((rij) => rij.centen)).toEqual([125000, null]);
    expect(view.materiaalUitvoeringCenten).toBe(125000);
    expect(view.materiaalZonderPrijs).toBe(1);
    expect(view.urenLabel).toBe("2 u");
    expect(view.uurprijsCenten).toBeNull();
    expect(view.rendabel).toBe("ja");
    expect(view.materiaalBoven).toBe(false);
    expect(view.urenBoven).toBe(false);
  });

  it("is niet rendabel als het materiaal of de uren boven de raming zitten", () => {
    const materiaal = bouwNacalculatie({
      overzicht,
      bevestigingen: [{ id: "o", name: "bevestiging.pdf", pdfPrice: "111770.24" }],
      minuten: null,
      openInklok: true,
    });
    expect(materiaal.rendabel).toBe("nee");
    expect(materiaal.materiaalBoven).toBe(true);
    expect(materiaal.urenLabel).toBeNull();
    expect(materiaal.openInklok).toBe(true);

    const uren = bouwNacalculatie({
      overzicht,
      bevestigingen: [],
      minuten: 35049,
      openInklok: false,
    });
    expect(uren.urenBoven).toBe(true);
    expect(uren.rendabel).toBe("nee");
  });

  it("zegt niets over rendement zonder overzicht", () => {
    const view = bouwNacalculatie({
      overzicht: null,
      bevestigingen: [{ id: "o", name: "bevestiging.pdf", pdfPrice: "10.00" }],
      minuten: 60,
      openInklok: false,
    });
    expect(view.rendabel).toBe("onbekend");
    expect(view.materiaalUitvoeringCenten).toBe(1000);
    expect(view.uurprijsCenten).toBeNull();
  });

  it("toont een uurprijs alleen als die wordt meegegeven", () => {
    const view = bouwNacalculatie({
      overzicht,
      bevestigingen: [],
      minuten: 60,
      openInklok: false,
      uurprijsCenten: 4500,
    });
    expect(view.uurprijsCenten).toBe(4500);
  });

  it("zet per categorie de offerte naast de som van bestellingen, en laat een bestelling zonder categorie staan", () => {
    const materiaal = (naam: string, centen: number, teltMee: boolean): CalculatieMateriaal => ({
      naam,
      toelichting: null,
      netto: { tekst: String(centen), centen },
      verkoop: null,
      teltMee,
    });
    const view = bouwNacalculatie({
      overzicht: {
        ...overzicht,
        materiaal: [
          materiaal("Profielen", 3056505, false),
          materiaal("Totaal Profielen", 3690641, true),
          materiaal("Beslag", 830591, true),
          materiaal("Toebehoren", 764734, true),
          materiaal("Rubbers", 138569, true),
          materiaal("Glas", 5714985, true),
          materiaal("zonder winst", 37503, true),
        ],
      },
      bevestigingen: [],
      bestellingen: [
        { id: "p", name: "profiel.pdf", pdfPrice: "100.00", costCategory: "profielen" },
        { id: "p2", name: "nog-een.pdf", pdfPrice: "25.50", costCategory: "profielen" },
        { id: "leeg", name: "geen-prijs.pdf", pdfPrice: null, costCategory: "profielen" },
        { id: "oud", name: "oud.pdf", pdfPrice: "9.00", costCategory: null },
        { id: "fout", name: "verkeerd.pdf", pdfPrice: "4.00", costCategory: "verf" },
      ],
      minuten: null,
      openInklok: false,
    });
    expect(view.categorieen.map((rij) => rij.categorie)).toEqual([
      "profielen",
      "beslag",
      "toebehoren",
      "rubbers",
      "glas",
      "zonder winst",
    ]);
    expect(view.categorieen.find((rij) => rij.categorie === "profielen")).toEqual({
      categorie: "profielen",
      offerteCenten: 3690641,
      uitvoeringCenten: 12550,
      zonderPrijs: 1,
    });
    expect(view.categorieen.find((rij) => rij.categorie === "beslag")?.offerteCenten).toBe(830591);
    expect(view.categorieen.find((rij) => rij.categorie === "beslag")?.uitvoeringCenten).toBeNull();
    expect(view.categorieen.find((rij) => rij.categorie === "glas")?.offerteCenten).toBe(5714985);
    expect(view.categorieen.find((rij) => rij.categorie === "zonder winst")?.offerteCenten).toBe(37503);
    expect(view.zonderCategorie).toEqual([
      { id: "oud", naam: "oud.pdf", centen: 900 },
      { id: "fout", naam: "verkeerd.pdf", centen: 400 },
    ]);
    const gekozen = bestellingenUitDocumenten([
      { id: "b", name: "bestelling.pdf", category: "BESTELLINGEN", pdfPrice: "10.00", costCategory: "glas" },
      { id: "o", name: "bevestiging.pdf", category: "ORDERBEVESTIGING", pdfPrice: "80.00", costCategory: "glas" },
      { id: "oud", name: "oud.pdf", category: "BESTELLINGEN" },
    ]);
    expect(gekozen.map((rij) => rij.costCategory)).toEqual(["glas", null]);
  });
});
