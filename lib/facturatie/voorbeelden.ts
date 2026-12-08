/**
 * Sample invoices so the Exact screens can be seen.
 * Every row is an example. Nothing here is booked and nothing calls Exact.
 */

import type { FacturatieStap } from "@/lib/facturatie/scherm";

export const VOORBEELD_LABEL = "Voorbeeld";

export const VOORBEELD_TEKST =
  "Voorbeeld. Geen echte boeking en geen koppeling met Exact Online.";

const BTW = 21;

export type VoorbeeldRegel = {
  artikel: string;
  omschrijving: string;
  aantal: number;
  eenheid: string;
  nettoprijsCent: number;
  korting: number;
  btw: string;
};

export type VoorbeeldFactuur = {
  id: string;
  nummer: string;
  klant: string;
  contact: string;
  /** ISO date, yyyy-mm-dd */
  datum: string;
  vervaldatum: string;
  omschrijving: string;
  referentie: string;
  valuta: "EUR";
  conditie: string;
  status: "Concept" | "Open" | "Vervallen" | "Betaald";
  uitvoer: string;
  betaaldOp: string | null;
  vervallenDagen: number | null;
  laatsteHerinnering: string | null;
  volgendeHerinnering: string | null;
  regels: VoorbeeldRegel[];
  /** Concept uit de vorderingsstaat of uit een dienstdossier. Voorbeeldfacturen laten dit leeg. */
  herkomst?: "vordering" | "dienst";
  /** Te factureren bedrag in cent. Er komt geen extra btw bij. */
  vastBedragCent?: number;
};

function regel(
  artikel: string,
  omschrijving: string,
  aantal: number,
  nettoprijsCent: number,
): VoorbeeldRegel {
  return { artikel, omschrijving, aantal, eenheid: "st", nettoprijsCent, korting: 0, btw: "Hoog 21%" };
}

export const VOORBEELD_FACTUREN: VoorbeeldFactuur[] = [
  {
    id: "concept",
    nummer: "VOORBEELD-CONCEPT",
    klant: "Voorbeeldklant Ramenshop",
    contact: "Jan Voorbeeld",
    datum: "2026-12-02",
    vervaldatum: "2027-01-01",
    omschrijving: "Voorbeeld chassis en plaatsing",
    referentie: "VOORBEELD-REF",
    valuta: "EUR",
    conditie: "30 dagen",
    status: "Concept",
    uitvoer: "Nog niet verzonden",
    betaaldOp: null,
    vervallenDagen: null,
    laatsteHerinnering: null,
    volgendeHerinnering: null,
    regels: [
      regel("CH-VB", "Chassis voorgevel", 2, 125_000),
      regel("PL-VB", "Plaatsing", 1, 48_000),
    ],
  },
  {
    id: "open",
    nummer: "VOORBEELD-2026-014",
    klant: "Voorbeeldklant De Linde",
    contact: "Marie Voorbeeld",
    datum: "2026-11-12",
    vervaldatum: "2026-12-12",
    omschrijving: "Voorbeeld glas en kitwerk",
    referentie: "VOORBEELD-LINDE",
    valuta: "EUR",
    conditie: "30 dagen",
    status: "Open",
    uitvoer: "E-mail",
    betaaldOp: null,
    vervallenDagen: null,
    laatsteHerinnering: null,
    volgendeHerinnering: null,
    regels: [
      regel("GL-VB", "Glas helder", 4, 18_000),
      regel("KT-VB", "Kitwerk", 1, 16_000),
    ],
  },
  {
    id: "vervallen",
    nummer: "VOORBEELD-2026-008",
    klant: "Voorbeeldklant Hofstraat",
    contact: "Piet Voorbeeld",
    datum: "2026-09-01",
    vervaldatum: "2026-10-01",
    omschrijving: "Voorbeeld schuifraam",
    referentie: "VOORBEELD-HOF",
    valuta: "EUR",
    conditie: "30 dagen",
    status: "Vervallen",
    uitvoer: "E-mail",
    betaaldOp: null,
    vervallenDagen: 64,
    laatsteHerinnering: "2026-10-15",
    volgendeHerinnering: "2026-12-15",
    regels: [
      regel("SR-VB", "Schuifraam", 1, 240_000),
      regel("HR-VB", "Hor", 2, 9_000),
    ],
  },
  {
    id: "betaald",
    nummer: "VOORBEELD-2026-003",
    klant: "Voorbeeldklant Parkzicht",
    contact: "An Voorbeeld",
    datum: "2026-08-04",
    vervaldatum: "2026-09-03",
    omschrijving: "Voorbeeld onderhoud draai-kiep",
    referentie: "VOORBEELD-PARK",
    valuta: "EUR",
    conditie: "30 dagen",
    status: "Betaald",
    uitvoer: "Afgedrukt",
    betaaldOp: "2026-08-28",
    vervallenDagen: null,
    laatsteHerinnering: null,
    volgendeHerinnering: null,
    regels: [
      regel("OH-VB", "Onderhoud draai-kiep", 3, 7_500),
    ],
  },
];

export const VOORBEELD_CREDIT: VoorbeeldFactuur = {
  id: "credit",
  nummer: "VOORBEELD-CREDIT",
  klant: "Voorbeeldklant Parkzicht",
  contact: "An Voorbeeld",
  datum: "2026-12-04",
  vervaldatum: "2026-12-04",
  omschrijving: "Voorbeeld credit op onderhoud",
  referentie: "VOORBEELD-2026-003",
  valuta: "EUR",
  conditie: "Contant",
  status: "Concept",
  uitvoer: "Nog niet verzonden",
  betaaldOp: null,
  vervallenDagen: null,
  laatsteHerinnering: null,
  volgendeHerinnering: null,
  regels: [
    regel("OH-VB", "Credit voorbeeld onderhoud", 1, 7_500),
  ],
};

export const VOORBEELD_PEILDATUM = "2026-12-04";

export function regelBedragCent(regelItem: VoorbeeldRegel): number {
  return regelItem.aantal * regelItem.nettoprijsCent;
}

export function exclCent(factuur: VoorbeeldFactuur): number {
  return factuur.regels.reduce((sum, item) => sum + regelBedragCent(item), 0);
}

export function btwCent(factuur: VoorbeeldFactuur): number {
  return Math.round(exclCent(factuur) * BTW / 100);
}

export function inclCent(factuur: VoorbeeldFactuur): number {
  return exclCent(factuur) + btwCent(factuur);
}

export function bedrag(cent: number): string {
  const sign = cent < 0 ? "-" : "";
  const abs = Math.abs(cent);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${grouped},${frac}`;
}

export function euro(cent: number): string {
  return `€ ${bedrag(cent)}`;
}

export function toonDatum(iso: string | null): string {
  if (!iso) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : iso;
}

export function isStoredConcept(factuur: { herkomst?: string; status?: string }): boolean {
  return (factuur.herkomst === "vordering" || factuur.herkomst === "dienst") && factuur.status === "Concept";
}

export function facturenVoor(stap: FacturatieStap, concepten: readonly VoorbeeldFactuur[] = []): VoorbeeldFactuur[] {
  const extra = concepten.filter((factuur) => isStoredConcept(factuur));
  if (stap === "aanmaken" || stap === "afdrukken") {
    const basis = VOORBEELD_FACTUREN.filter((factuur) => factuur.status === "Concept");
    return stap === "afdrukken" ? [...basis, ...extra.filter((factuur) => !basis.some((row) => row.id === factuur.id))] : basis;
  }
  if (stap === "creditnota") return [VOORBEELD_CREDIT];
  if (stap === "historie") return VOORBEELD_FACTUREN.filter((factuur) => factuur.status !== "Concept");
  if (stap === "openstaand" || stap === "ouderdom") return VOORBEELD_FACTUREN.filter((factuur) => factuur.status === "Open" || factuur.status === "Vervallen");
  if (stap === "vervallen" || stap === "herinneringen") return VOORBEELD_FACTUREN.filter((factuur) => factuur.status === "Vervallen");
  if (stap === "betaald") return VOORBEELD_FACTUREN.filter((factuur) => factuur.status === "Betaald");
  if (stap === "terugkerend") return [];
  return stap === "overzicht" ? [...VOORBEELD_FACTUREN, ...extra.filter((factuur) => !VOORBEELD_FACTUREN.some((row) => row.id === factuur.id))] : VOORBEELD_FACTUREN;
}

export function openstaandCent(factuur: VoorbeeldFactuur): number {
  return factuur.status === "Betaald" || factuur.status === "Concept" ? 0 : inclCent(factuur);
}

export function betaaldCent(factuur: VoorbeeldFactuur): number {
  return factuur.status === "Betaald" ? inclCent(factuur) : 0;
}

export function tegelCent(): { openstaand: number; betaald: number; vervallen: number } {
  const open = VOORBEELD_FACTUREN.filter((factuur) => factuur.status === "Open" || factuur.status === "Vervallen");
  const betaald = VOORBEELD_FACTUREN.filter((factuur) => factuur.status === "Betaald");
  const vervallen = VOORBEELD_FACTUREN.filter((factuur) => factuur.status === "Vervallen");
  return {
    openstaand: open.reduce((sum, factuur) => sum + inclCent(factuur), 0),
    betaald: betaald.reduce((sum, factuur) => sum + inclCent(factuur), 0),
    vervallen: vervallen.reduce((sum, factuur) => sum + inclCent(factuur), 0),
  };
}

/** Example aging at the sample peildatum, counted from the due date. */
export function ouderdomCent(): Record<string, number> {
  return {
    "Niet vervallen": openstaandCent(VOORBEELD_FACTUREN[1]),
    "1–30 dagen": 0,
    "31–60 dagen": 0,
    "61–90 dagen": openstaandCent(VOORBEELD_FACTUREN[2]),
    "91–120 dagen": 0,
    "Ouder dan 120 dagen": 0,
  };
}

export type VoorbeeldRij = { id: string; cellen: Record<string, string>; concept?: boolean };

export function rijenVoor(stap: FacturatieStap, concepten: readonly VoorbeeldFactuur[] = []): VoorbeeldRij[] {
  if (stap === "terugkerend") {
    return [{
      id: "vast",
      cellen: {
        omschrijving: "Voorbeeld onderhoudscontract",
        relatie: "Voorbeeldklant Parkzicht",
        volgende: "januari 2027",
      },
    }];
  }
  return facturenVoor(stap, concepten).map((factuur) => ({
    id: factuur.id,
    cellen: cellenVoor(factuur, stap),
    concept: isStoredConcept(factuur),
  }));
}

function cellenVoor(factuur: VoorbeeldFactuur, stap: FacturatieStap): Record<string, string> {
  if (stap === "herinneringen") {
    return {
      nummer: factuur.nummer,
      relatie: factuur.klant,
      vervaldatum: toonDatum(factuur.vervaldatum),
      laatste: toonDatum(factuur.laatsteHerinnering),
      volgende: toonDatum(factuur.volgendeHerinnering),
    };
  }
  if (stap === "openstaand" || stap === "vervallen" || stap === "betaald" || stap === "ouderdom") {
    return {
      nummer: factuur.nummer,
      relatie: factuur.klant,
      datum: toonDatum(factuur.datum),
      vervaldatum: toonDatum(factuur.vervaldatum),
      openstaand: bedrag(openstaandCent(factuur)),
      betaald: bedrag(betaaldCent(factuur)),
      vervallen: factuur.vervallenDagen ? `${factuur.vervallenDagen} dagen` : "Nee",
    };
  }
  return {
    nummer: factuur.nummer,
    omschrijving: factuur.omschrijving,
    relatie: factuur.klant,
    datum: toonDatum(factuur.datum),
    vervaldatum: toonDatum(factuur.vervaldatum),
    bedrag: bedrag(factuur.vastBedragCent ?? inclCent(factuur)),
    valuta: factuur.valuta,
    status: factuur.status,
    uitvoer: factuur.uitvoer,
  };
}

export function regelCellen(item: VoorbeeldRegel): Record<string, string> {
  return {
    artikel: item.artikel,
    omschrijving: item.omschrijving,
    aantal: String(item.aantal),
    eenheid: item.eenheid,
    nettoprijs: bedrag(item.nettoprijsCent),
    korting: String(item.korting),
    btw: item.btw,
    bedrag: bedrag(regelBedragCent(item)),
  };
}
