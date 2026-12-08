import { bevestigingenUitDocumenten, bouwNacalculatie, prijsCenten } from "../nacalculatie";
import type { CalculatieOverzicht } from "../calculatie-overzicht";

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
});
