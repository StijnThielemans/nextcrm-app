/**
 * Vorderingsstaat op het projectdossier.
 *
 * Sjabloon: Progress Payment (3P), MIT.
 * https://github.com/sedat4ras/progress-payment
 * Daar mag een model een lijn hooguit benoemen. Het bepaalt nooit een prijs.
 * De OpenAI-backend van dat programma leest alleen OPENAI_API_KEY.
 * Deze staat roept dat niet aan en leest die variabele niet.
 * De lijnen komen uit de gewonnen offerte-pdf's die al op het dossier staan.
 */

import type { VoorbeeldFactuur, VoorbeeldRegel } from "@/lib/facturatie/voorbeelden";
import { parseGrossTotalInput } from "@/lib/sales/gross-total";

/** Enige variabelenaam als later toch een model nodig is. Geen waarde. */
export const OPENAI_KEY_NAME = "OPENAI_API_KEY";

export type QuotePositionBron = {
  id: string;
  number: string;
  title: string;
  text: string;
  quantity: string | null;
  /** Bedrag dat op de pdf staat. Leeg als de lijn geen prijs heeft. */
  price: number | null;
};

export type QuoteForStaat = {
  id: string;
  pdfId: string;
  name: string;
  /** Bestaande win-markering: won_at of de aanvaarde offerte. Geen nieuwe status. */
  won: boolean;
  /** Opgeslagen totaal bruto. Alleen als de pdf geen positielijnen geeft. */
  gross: number | null;
  /** Btw-tarief dat al op de offerte staat. Wordt niet opnieuw doorgerekend. */
  vatRate: number | null;
  positions: QuotePositionBron[];
};

export type MeerwerkInvoer = {
  id: string;
  omschrijving: string;
  /** Euro die de gebruiker typte. Leeg tot er een prijs staat. */
  bedrag: number | null;
  percent: number | null;
};

export type StaatLijn = {
  key: string;
  soort: "contract" | "meerwerk";
  quoteId: string | null;
  pdfId: string | null;
  positionId: string | null;
  nummer: string;
  titel: string;
  tekst: string;
  quantity: string | null;
  bronEuro: number | null;
  vatRate: number | null;
  percent: number | null;
  gevorderdCent: number | null;
};

export type Staat = {
  contract: StaatLijn[];
  meerwerk: StaatLijn[];
};

export type VorderingView = {
  projectId: string;
  projectNumber: string;
  customerName: string | null;
  status: string;
  locked: boolean;
  quotes: QuoteForStaat[];
  percents: Record<string, number>;
  meerwerk: MeerwerkInvoer[];
  factuur: VoorbeeldFactuur | null;
};

export function legeVordering(project: {
  id: string;
  projectNumber: string;
  customerName: string | null;
  status: string;
}): VorderingView {
  return {
    projectId: project.id,
    projectNumber: project.projectNumber,
    customerName: project.customerName,
    status: project.status,
    locked: project.status === "VERLOREN",
    quotes: [],
    percents: {},
    meerwerk: [],
    factuur: null,
  };
}

/** Verloren blijft verloren. Die offertes komen niet op de staat. */
export function bronOffertes(status: string | null | undefined, quotes: readonly QuoteForStaat[]): QuoteForStaat[] {
  if (status === "VERLOREN") return [];
  return quotes.filter((quote) => quote.won);
}

export function lijnSleutel(quoteId: string, positionId: string | null): string {
  return positionId ? `${quoteId}:${positionId}` : `${quoteId}:pdf`;
}

/** Geheel procent van 0 tot 100. Leeg is nog niet ingevuld. 0 is wel ingevuld. */
export function leesProcent(value: unknown): number | null {
  if (value == null || value === "") return null;
  const raw = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
  if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < 0 || raw > 100) return null;
  return raw;
}

/** Euro die de gebruiker typte. Leeg is geen prijs, niet nul. */
export function leesBedrag(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value * 100) / 100;
  }
  try {
    const parsed = Number(parseGrossTotalInput(String(value)));
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Eén afronding: eerst naar cent, dan het procent daarvan. */
export function gevorderdCent(euro: number, percent: number): number | null {
  if (!Number.isFinite(euro) || euro < 0) return null;
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) return null;
  const cent = Math.round(euro * 100);
  return Math.round((cent * percent) / 100);
}

function contractVan(quotes: readonly QuoteForStaat[], percents: Readonly<Record<string, number | null>>): StaatLijn[] {
  const lines: StaatLijn[] = [];
  for (const quote of quotes) {
    if (quote.positions.length > 0) {
      for (const position of quote.positions) {
        const key = lijnSleutel(quote.id, position.id);
        const percent = percents[key] ?? null;
        lines.push({
          key,
          soort: "contract",
          quoteId: quote.id,
          pdfId: quote.pdfId,
          positionId: position.id,
          nummer: position.number,
          titel: position.title,
          tekst: position.text,
          quantity: position.quantity,
          bronEuro: position.price,
          vatRate: quote.vatRate,
          percent,
          gevorderdCent: position.price == null || percent == null ? null : gevorderdCent(position.price, percent),
        });
      }
      continue;
    }
    const key = lijnSleutel(quote.id, null);
    const percent = percents[key] ?? null;
    lines.push({
      key,
      soort: "contract",
      quoteId: quote.id,
      pdfId: quote.pdfId,
      positionId: null,
      nummer: quote.name,
      titel: quote.name,
      tekst: quote.name,
      quantity: null,
      bronEuro: quote.gross,
      vatRate: quote.vatRate,
      percent,
      gevorderdCent: quote.gross == null || percent == null ? null : gevorderdCent(quote.gross, percent),
    });
  }
  return lines;
}

function meerwerkLijnen(rows: readonly MeerwerkInvoer[]): StaatLijn[] {
  return rows.map((row) => ({
    key: `meerwerk:${row.id}`,
    soort: "meerwerk" as const,
    quoteId: null,
    pdfId: null,
    positionId: null,
    nummer: row.omschrijving.trim(),
    titel: row.omschrijving.trim(),
    tekst: row.omschrijving.trim(),
    quantity: null,
    bronEuro: row.bedrag,
    vatRate: null,
    percent: row.percent,
    gevorderdCent: row.bedrag == null || row.percent == null ? null : gevorderdCent(row.bedrag, row.percent),
  }));
}

export function staatBouwen(
  status: string | null | undefined,
  quotes: readonly QuoteForStaat[],
  percents: Readonly<Record<string, number | null>>,
  meerwerk: readonly MeerwerkInvoer[],
): Staat {
  return {
    contract: contractVan(bronOffertes(status, quotes), percents),
    meerwerk: meerwerkLijnen(meerwerk),
  };
}

export function alleLijnen(staat: Staat): StaatLijn[] {
  return [...staat.contract, ...staat.meerwerk];
}

export function percentagesIngevuld(staat: Staat): boolean {
  const lines = alleLijnen(staat);
  return lines.length > 0 && lines.every((line) => line.percent != null);
}

/**
 * De knop Facturatie.
 * Elk procent is ingevuld, elke meerwerklijn heeft een prijs die de gebruiker typte,
 * en minstens één lijn vordert een positief bedrag uit de offerte of uit die prijs.
 */
export function factuurKnop(staat: Staat): boolean {
  if (!percentagesIngevuld(staat)) return false;
  if (staat.meerwerk.some((line) => line.bronEuro == null || !line.titel)) return false;
  return alleLijnen(staat).some((line) => (line.gevorderdCent ?? 0) > 0 && line.bronEuro != null);
}

export type PercentInvoer = { key: string; percent: unknown };
export type MeerwerkInvoerRuw = { id: string; omschrijving: unknown; bedrag: unknown; percent: unknown };

export function staatVanInvoer(
  status: string | null | undefined,
  quotes: readonly QuoteForStaat[],
  percentInvoer: readonly PercentInvoer[],
  meerwerkInvoer: readonly MeerwerkInvoerRuw[],
): { staat: Staat; error?: "percent" | "price" } {
  const basis = staatBouwen(status, quotes, {}, []);
  const percents: Record<string, number | null> = {};
  const gezien = new Set<string>();
  for (const row of percentInvoer) {
    if (!basis.contract.some((line) => line.key === row.key)) continue;
    const percent = leesProcent(row.percent);
    if (percent == null) return { staat: basis, error: "percent" };
    percents[row.key] = percent;
    gezien.add(row.key);
  }
  if (basis.contract.some((line) => !gezien.has(line.key))) {
    return { staat: staatBouwen(status, quotes, percents, []), error: "percent" };
  }
  const meerwerk: MeerwerkInvoer[] = [];
  for (const row of meerwerkInvoer) {
    const id = String(row.id ?? "").trim();
    if (!id) return { staat: basis, error: "percent" };
    const percent = leesProcent(row.percent);
    if (percent == null) return { staat: basis, error: "percent" };
    const bedrag = leesBedrag(row.bedrag);
    const omschrijving = String(row.omschrijving ?? "").trim();
    if (bedrag == null || !omschrijving) return { staat: basis, error: "price" };
    meerwerk.push({ id, omschrijving, bedrag, percent });
  }
  return { staat: staatBouwen(status, quotes, percents, meerwerk) };
}

export type FactuurMeta = {
  id: string;
  projectNumber: string;
  customerName: string | null;
  /** yyyy-mm-dd, Europe/Brussels. */
  datum: string;
};

export function brusselDatum(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function plusDagen(iso: string, dagen: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + dagen);
  return date.toISOString().slice(0, 10);
}

function btwCode(rate: number | null): string {
  if (rate == null || !Number.isFinite(rate)) return "—";
  const shown = Number.isInteger(rate) ? String(rate) : String(rate).replace(".", ",");
  return `${shown}%`;
}

function omschrijvingVan(line: StaatLijn): string {
  const naam = line.nummer && line.titel && line.nummer !== line.titel
    ? `${line.nummer} ${line.titel}`
    : (line.titel || line.nummer);
  return `${naam} · ${line.percent}%`.trim();
}

/** Conceptfactuur. Bedragen komen alleen uit de staat. Geen btw erbovenop, geen Exact. */
export function factuurUitStaat(staat: Staat, meta: FactuurMeta): VoorbeeldFactuur | null {
  if (!factuurKnop(staat)) return null;
  const regels: VoorbeeldRegel[] = [];
  let sum = 0;
  for (const line of alleLijnen(staat)) {
    if (line.gevorderdCent == null || line.gevorderdCent <= 0 || line.bronEuro == null || line.percent == null) continue;
    sum += line.gevorderdCent;
    regels.push({
      artikel: `L${regels.length + 1}`,
      omschrijving: omschrijvingVan(line),
      aantal: 1,
      eenheid: "st",
      nettoprijsCent: line.gevorderdCent,
      korting: 0,
      btw: btwCode(line.vatRate),
    });
  }
  if (regels.length === 0 || sum <= 0) return null;
  const klant = meta.customerName?.trim() || meta.projectNumber;
  return {
    id: meta.id,
    nummer: `VORD-${meta.projectNumber}`,
    klant,
    contact: klant,
    datum: meta.datum,
    vervaldatum: plusDagen(meta.datum, 30),
    omschrijving: `Vordering ${meta.projectNumber}`,
    referentie: meta.projectNumber,
    valuta: "EUR",
    conditie: "30 dagen",
    status: "Concept",
    uitvoer: "Nog niet verzonden",
    betaaldOp: null,
    vervallenDagen: null,
    laatsteHerinnering: null,
    volgendeHerinnering: null,
    regels,
    herkomst: "vordering",
    vastBedragCent: sum,
  };
}
