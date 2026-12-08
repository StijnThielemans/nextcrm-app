import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

import { VorderingWerkblad } from "@/app/[locale]/(routes)/projectleiding/projecten/[projectId]/Vordering";
import type { QuoteForStaat, VorderingView } from "../vordering";
import {
  OPENAI_KEY_NAME,
  factuurKnop,
  factuurUitStaat,
  gevorderdCent,
  leesProcent,
  staatBouwen,
  staatVanInvoer,
} from "../vordering";

jest.mock("@prisma/client", () => ({
  Prisma: {
    Decimal: class Decimal {
      n: number;
      constructor(value: unknown) {
        this.n = Number(value);
      }
      gt(other: { n?: number }) {
        return this.n > Number(other?.n ?? other);
      }
      toFixed(digits: number) {
        return this.n.toFixed(digits);
      }
    },
  },
}));
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

jest.mock("@/actions/crm/projectleiding/vordering", () => ({
  saveVorderingPercentAction: jest.fn(),
  saveVorderingMeerwerkAction: jest.fn(),
  createVorderingFactuurAction: jest.fn(),
}));

function html(node: React.ReactElement) {
  return renderToStaticMarkup(node);
}

function quote(over: Partial<QuoteForStaat> & Pick<QuoteForStaat, "id" | "name">): QuoteForStaat {
  return {
    pdfId: over.pdfId ?? `pdf-${over.id}`,
    won: over.won ?? true,
    gross: over.gross ?? null,
    vatRate: over.vatRate ?? 21,
    positions: over.positions ?? [],
    ...over,
  };
}

const meta = {
  id: "factuur-1",
  projectNumber: "1000000126",
  customerName: "Ramenshop",
  datum: "2026-12-05",
};

describe("vorderingsstaat", () => {
  it("maakt van gewonnen pdf's lijnen en laat een verloren dossier met rust", () => {
    const wonPdf = quote({
      id: "won-pdf",
      name: "offerte-a.pdf",
      gross: 7709.95,
      positions: [],
    });
    const wonPosities = quote({
      id: "won-pos",
      name: "offerte-b.pdf",
      gross: 9999,
      positions: [
        { id: "0", number: "0.1", title: "Deurelement 1440mm", text: "Reynaers MasterLine 8", quantity: "1,00 stuk(s)", price: 4286.13 },
        { id: "1", number: "0.2", title: "Deurelement 2710mm", text: "DIN R", quantity: "1,00 stuk(s)", price: 3423.82 },
      ],
    });
    const open = quote({ id: "open", name: "offerte-open.pdf", won: false, gross: 5000, positions: [] });
    const staat = staatBouwen("GEWONNEN", [wonPdf, wonPosities, open], {}, []);

    expect(staat.contract.map((line) => line.key)).toEqual(["won-pdf:pdf", "won-pos:0", "won-pos:1"]);
    expect(staat.contract[0]).toMatchObject({ bronEuro: 7709.95, tekst: "offerte-a.pdf", positionId: null });
    expect(staat.contract[1]).toMatchObject({ bronEuro: 4286.13, tekst: "Reynaers MasterLine 8", titel: "Deurelement 1440mm" });
    expect(staat.contract.map((line) => line.bronEuro)).not.toContain(9999);
    expect(staat.contract.map((line) => line.bronEuro)).not.toContain(5000);

    const verloren = staatBouwen("VERLOREN", [
      quote({ id: "lost", name: "OFF-2026-0014.pdf", won: true, gross: 37215.03, positions: [] }),
    ], { "lost:pdf": 100 }, []);
    expect(verloren.contract).toEqual([]);
    expect(factuurKnop(verloren)).toBe(false);
    expect(factuurUitStaat(verloren, meta)).toBeNull();
  });

  it("rekent het procent op het offertebedrag en verzint geen prijs", () => {
    expect(gevorderdCent(4286.13, 40)).toBe(171445);
    expect(gevorderdCent(10.01, 50)).toBe(501);
    expect(gevorderdCent(100, 0)).toBe(0);
    expect(leesProcent("")).toBeNull();
    expect(leesProcent(0)).toBe(0);
    expect(leesProcent(100)).toBe(100);
    expect(leesProcent(101)).toBeNull();
    expect(leesProcent(40.5)).toBeNull();
    expect(leesProcent("40")).toBe(40);

    const quotes = [quote({
      id: "q",
      name: "offerte.pdf",
      positions: [
        { id: "0", number: "0.1", title: "Raam", text: "Vast raam", quantity: "1,00 stuk(s)", price: 4286.13 },
        { id: "1", number: "0.2", title: "Deur", text: "Zonder prijs op de pdf", quantity: "1,00 stuk(s)", price: null },
      ],
    })];
    const zonder = staatBouwen("GEWONNEN", quotes, { "q:0": 40 }, []);
    expect(factuurKnop(zonder)).toBe(false);
    const met = staatBouwen("GEWONNEN", quotes, { "q:0": 40, "q:1": 25 }, []);
    expect(met.contract[1].gevorderdCent).toBeNull();
    expect(factuurKnop(met)).toBe(true);
    const factuur = factuurUitStaat(met, meta);
    expect(factuur?.vastBedragCent).toBe(171445);
    expect(factuur?.regels).toEqual([
      expect.objectContaining({
        omschrijving: "0.1 Raam · 40%",
        nettoprijsCent: 171445,
        btw: "21%",
        aantal: 1,
      }),
    ]);
    expect(factuur?.regels.some((regel) => regel.omschrijving.includes("Deur"))).toBe(false);
    expect(factuur?.status).toBe("Concept");
    expect(factuur?.herkomst).toBe("vordering");
    expect(factuur?.nummer).toBe("VORD-1000000126");
  });

  it("toont de factuurknop pas als de procenten staan en de meerwerkprijs van de gebruiker komt", () => {
    const quotes = [quote({
      id: "q",
      name: "offerte.pdf",
      positions: [
        { id: "0", number: "0.1", title: "Raam", text: "Vast raam", quantity: null, price: 1000 },
      ],
    })];
    expect(factuurKnop(staatBouwen("GEWONNEN", quotes, {}, []))).toBe(false);
    expect(factuurKnop(staatBouwen("GEWONNEN", quotes, { "q:0": 0 }, []))).toBe(false);

    const klaar = staatVanInvoer("GEWONNEN", quotes, [{ key: "q:0", percent: 50 }], [
      { id: "mw-1", omschrijving: "Extra dorpel", bedrag: "150,00", percent: 100 },
    ]);
    expect(klaar.error).toBeUndefined();
    expect(factuurKnop(klaar.staat)).toBe(true);
    const factuur = factuurUitStaat(klaar.staat, meta);
    expect(factuur?.vastBedragCent).toBe(50000 + 15000);
    expect(factuur?.regels.map((regel) => regel.nettoprijsCent)).toEqual([50000, 15000]);
    expect(factuur?.regels[1].omschrijving).toBe("Extra dorpel · 100%");

    const zonderPrijs = staatVanInvoer("GEWONNEN", quotes, [{ key: "q:0", percent: 50 }], [
      { id: "mw-1", omschrijving: "Extra dorpel", bedrag: "", percent: 100 },
    ]);
    expect(zonderPrijs.error).toBe("price");
    expect(factuurUitStaat(zonderPrijs.staat, meta)).toBeNull();

    const half = staatVanInvoer("GEWONNEN", quotes, [], []);
    expect(half.error).toBe("percent");
    expect(factuurKnop(half.staat)).toBe(false);
    expect(OPENAI_KEY_NAME).toBe("OPENAI_API_KEY");
  });
});

function view(percents: Record<string, number>, meerwerk: VorderingView["meerwerk"] = []): VorderingView {
  return {
    projectId: "p1",
    projectNumber: "1000000126",
    customerName: "Ramenshop",
    status: "GEWONNEN",
    locked: false,
    quotes: [quote({
      id: "q",
      name: "offerte.pdf",
      positions: [
        { id: "0", number: "0.1", title: "Deurelement", text: "Reynaers MasterLine 8", quantity: "1,00 stuk(s)", price: 4286.13 },
      ],
    })],
    percents,
    meerwerk,
    factuur: null,
  };
}

describe("vordering op het scherm", () => {
  it("toont de lijn en de factuurknop alleen met een ingevuld procent", () => {
    const leeg = html(React.createElement(VorderingWerkblad, { view: view({}) }));
    expect(leeg).toContain("Deurelement");
    expect(leeg).toContain("4.286,13");
    expect(leeg).toContain("Reynaers MasterLine 8");
    expect(leeg).toContain('data-testid="vordering-meerwerk"');
    expect(leeg).not.toContain('data-testid="vordering-facturatie"');

    const gevuld = html(React.createElement(VorderingWerkblad, { view: view({ "q:0": 40 }) }));
    expect(gevuld).toContain('data-testid="vordering-facturatie"');
    expect(gevuld).toContain("1.714,45");
    expect(gevuld).toContain('hidden=""');
    expect(gevuld.split('data-testid="vordering-alle-procenten"').length - 1).toBe(1);
    expect(gevuld).toContain('data-testid="vordering-procent-q:0"');

    const leegContract = html(React.createElement(VorderingWerkblad, {
      view: { ...view({}), quotes: [] },
    }));
    expect(leegContract).not.toContain('data-testid="vordering-alle-procenten"');

    const verloren = html(React.createElement(VorderingWerkblad, {
      view: { ...view({ "q:0": 40 }), locked: true },
    }));
    expect(verloren).not.toContain('data-testid="vordering-alle-procenten"');
    expect(verloren).toContain('data-testid="vordering-procent-q:0"');
  });
});
