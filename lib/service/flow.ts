import type { VoorbeeldFactuur, VoorbeeldRegel } from "@/lib/facturatie/voorbeelden";
import { ServiceError } from "./errors";
import {
  isServiceOrigin,
  type ServiceOrigin,
} from "./labels";

/** Vier weken na de leverdatum, onder voorbehoud. */
export const RESERVE_DAYS = 28;

export const SERVICE_FLOWS = ["SERVICEOPDRACHT", "AFWERKING"] as const;
export type ServiceFlow = (typeof SERVICE_FLOWS)[number];

export const SO_ORIGINS = ["EMAIL", "COLLEAGUE", "PHONE", "WHATSAPP"] as const;
export const FINISH_ORIGINS = ["PROJECT_LEADER"] as const;

export const QUOTE_ROUTES = ["ZELF", "CALCULATIE"] as const;
export type ServiceQuoteRoute = (typeof QUOTE_ROUTES)[number];

export const SERVICE_AFTERS = [
  "OPEN",
  "OPGELOST",
  "NIET_OPGELOST",
  "ALLES_IN_ORDE",
  "TERUG_PROJECTLEIDER",
  "TERUG_ANALYSE",
] as const;
export type ServiceAfter = (typeof SERVICE_AFTERS)[number];

export type PostalRegion =
  | "Brussel"
  | "Vlaams-Brabant"
  | "Antwerpen"
  | "Limburg"
  | "Oost-Vlaanderen"
  | "West-Vlaanderen"
  | "Waals-Brabant"
  | "Henegouwen"
  | "Luik"
  | "Namen"
  | "Luxemburg";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isServiceFlow(value: string): value is ServiceFlow {
  return (SERVICE_FLOWS as readonly string[]).includes(value);
}

export function isQuoteRoute(value: string): value is ServiceQuoteRoute {
  return (QUOTE_ROUTES as readonly string[]).includes(value);
}

export function isServiceAfter(value: string): value is ServiceAfter {
  return (SERVICE_AFTERS as readonly string[]).includes(value);
}

export function originsFor(flow: ServiceFlow): readonly ServiceOrigin[] {
  return flow === "SERVICEOPDRACHT" ? SO_ORIGINS : FINISH_ORIGINS;
}

export function originFits(flow: ServiceFlow, origin: ServiceOrigin): boolean {
  return (originsFor(flow) as readonly string[]).includes(origin);
}

/** Regio uit de Belgische postcode. Geen postcode, geen regio. */
export function regionFromPostal(postal: string | null | undefined): PostalRegion | null {
  const digits = (postal ?? "").replace(/\D/g, "");
  if (digits.length < 4) return null;
  const code = Number(digits.slice(0, 4));
  if (!Number.isInteger(code)) return null;
  if (code >= 1000 && code <= 1299) return "Brussel";
  if (code >= 1300 && code <= 1499) return "Waals-Brabant";
  if ((code >= 1500 && code <= 1999) || (code >= 3000 && code <= 3499)) return "Vlaams-Brabant";
  if (code >= 2000 && code <= 2999) return "Antwerpen";
  if (code >= 3500 && code <= 3999) return "Limburg";
  if (code >= 4000 && code <= 4999) return "Luik";
  if (code >= 5000 && code <= 5999) return "Namen";
  if ((code >= 6000 && code <= 6599) || (code >= 7000 && code <= 7999)) return "Henegouwen";
  if (code >= 6600 && code <= 6999) return "Luxemburg";
  if (code >= 8000 && code <= 8999) return "West-Vlaanderen";
  if (code >= 9000 && code <= 9999) return "Oost-Vlaanderen";
  return null;
}

function addDays(iso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function reserveDay(delivery: string): string | null {
  if (!DAY.test(delivery)) return null;
  return addDays(delivery, RESERVE_DAYS);
}

/** Vink op het dossier. Er gaat geen bestelling naar een externe firma. */
export function liftOrder(checked: boolean): { recorded: boolean; external: false } {
  return { recorded: checked, external: false };
}

/** Vink op het dossier. Er wordt geen mail verstuurd. */
export function customerNotice(checked: boolean): { recorded: boolean; sendsMail: false } {
  return { recorded: checked, sendsMail: false };
}

/** Aanduiding op het dossier. Er vertrekt geen bericht. */
export function warehouseMark(checked: boolean): { visibleOnDossier: boolean; sendsMessage: false } {
  return { visibleOnDossier: checked, sendsMessage: false };
}

export function outcomeFits(flow: ServiceFlow, outcome: ServiceAfter): boolean {
  if (outcome === "OPEN") return true;
  if (flow === "SERVICEOPDRACHT") return outcome === "OPGELOST" || outcome === "NIET_OPGELOST";
  return outcome === "ALLES_IN_ORDE" || outcome === "TERUG_PROJECTLEIDER" || outcome === "TERUG_ANALYSE";
}

/** Niet opgelost of niet in orde gaat terug naar analyse. Een factuur volgt alleen bij een echte kost. */
export function statusForOutcome(outcome: ServiceAfter, invoiced: boolean): "IN_BEHANDELING" | "AFGEROND" | null {
  if (outcome === "NIET_OPGELOST" || outcome === "TERUG_ANALYSE" || outcome === "TERUG_PROJECTLEIDER") return "IN_BEHANDELING";
  if ((outcome === "OPGELOST" || outcome === "ALLES_IN_ORDE") && invoiced) return "AFGEROND";
  return null;
}

export type BillLine = {
  label: string;
  quantity: number;
  unit: string;
  /** Eurocent die al ergens staat. Leeg is geen prijs. */
  amountCent: number | null;
  btw: string;
};

/** Bedrag van een bestelregel. Alleen het bedrag dat op de regel staat. */
export function lineAmountCent(unitPrice: number | null, quantity: number | null, lineTotal: number | null): number | null {
  if (lineTotal != null && Number.isFinite(lineTotal) && lineTotal > 0) return Math.round(lineTotal * 100);
  if (
    unitPrice != null && quantity != null
    && Number.isFinite(unitPrice) && Number.isFinite(quantity)
    && unitPrice > 0 && quantity > 0
  ) {
    return Math.round(unitPrice * quantity * 100);
  }
  return null;
}

export function billableLines(lines: readonly BillLine[]): BillLine[] {
  return lines.filter((line) => Number.isInteger(line.amountCent) && (line.amountCent ?? 0) > 0);
}

/**
 * Conceptfactuur uit bedragen die al op het dossier staan.
 * Uren of onderdelen zonder bedrag vallen weg. Zonder één echt bedrag is er geen factuur.
 */
export function conceptFromAmounts(input: {
  id: string;
  number: string;
  customer: string;
  datum: string;
  reference: string;
  lines: readonly BillLine[];
}): VoorbeeldFactuur | null {
  const priced = billableLines(input.lines);
  if (priced.length === 0) return null;
  const regels: VoorbeeldRegel[] = priced.map((line, index) => ({
    artikel: `D${index + 1}`,
    omschrijving: line.label,
    aantal: line.quantity > 0 ? line.quantity : 1,
    eenheid: line.unit || "st",
    nettoprijsCent: line.amountCent ?? 0,
    korting: 0,
    btw: line.btw || "—",
  }));
  const sum = regels.reduce((total, line) => total + line.nettoprijsCent, 0);
  if (sum <= 0) return null;
  const klant = input.customer.trim() || input.number;
  const nummer = input.number.startsWith("DNV-") ? input.number : `DNV-${input.number}`;
  return {
    id: input.id,
    nummer,
    klant,
    contact: klant,
    datum: input.datum,
    vervaldatum: addDays(input.datum, 30),
    omschrijving: `Dienst na verkoop ${input.number}`,
    referentie: input.reference || input.number,
    valuta: "EUR",
    conditie: "30 dagen",
    status: "Concept",
    uitvoer: "Nog niet verzonden",
    betaaldOp: null,
    vervallenDagen: null,
    laatsteHerinnering: null,
    volgendeHerinnering: null,
    regels,
    herkomst: "dienst",
    vastBedragCent: sum,
  };
}

export type FlowOrderChoice = { id: string; number: string; delivery: string | null };
export type FlowQuoteChoice = { id: string; number: string };

export type FlowSheet = {
  flow: ServiceFlow | null;
  origin: ServiceOrigin;
  problem: string | null;
  partsNeeded: boolean | null;
  partsDetail: string | null;
  partsToOrder: boolean | null;
  orderId: string | null;
  quoteNeeded: boolean | null;
  quoteRoute: ServiceQuoteRoute | null;
  quoteId: string | null;
  peopleCount: number | null;
  crewIds: string[];
  estimateMinutes: number | null;
  stelling: boolean;
  kraan: boolean;
  hoogwerker: boolean;
  spin: boolean;
  tvh: boolean;
  deliveriesChecked: boolean;
  liftOrdered: boolean;
  cranePlanned: boolean;
  regionPlanned: boolean;
  customerNotified: boolean;
  articlesOnOrder: boolean | null;
  deliveryOn: string | null;
  reserveOn: string | null;
  planImmediately: boolean;
  reportToStijn: boolean;
  after: ServiceAfter;
  invoiceId: string | null;
  invoiceNumber: string | null;
};

export type FlowInput = {
  flow: string;
  origin: string;
  problem?: string;
  projectId?: string | null;
  partsNeeded?: boolean | null;
  partsDetail?: string;
  partsToOrder?: boolean | null;
  orderId?: string | null;
  quoteNeeded?: boolean | null;
  quoteRoute?: string | null;
  quoteId?: string | null;
  peopleCount?: number | null;
  crewIds?: string[];
  estimateMinutes?: number | null;
  stelling?: boolean;
  kraan?: boolean;
  hoogwerker?: boolean;
  spin?: boolean;
  tvh?: boolean;
  deliveriesChecked?: boolean;
  liftOrdered?: boolean;
  cranePlanned?: boolean;
  regionPlanned?: boolean;
  customerNotified?: boolean;
  articlesOnOrder?: boolean | null;
  deliveryOn?: string | null;
  planImmediately?: boolean;
  reportToStijn?: boolean;
  after?: string | null;
};

export type ParsedFlow = {
  flow: ServiceFlow;
  origin: ServiceOrigin;
  problem: string | null;
  projectId: string | null;
  partsNeeded: boolean | null;
  partsDetail: string | null;
  partsToOrder: boolean | null;
  orderId: string | null;
  quoteNeeded: boolean | null;
  quoteRoute: ServiceQuoteRoute | null;
  quoteId: string | null;
  peopleCount: number | null;
  crewIds: string[];
  estimateMinutes: number | null;
  stelling: boolean;
  kraan: boolean;
  hoogwerker: boolean;
  spin: boolean;
  tvh: boolean;
  deliveriesChecked: boolean;
  liftOrdered: boolean;
  cranePlanned: boolean;
  regionPlanned: boolean;
  customerNotified: boolean;
  articlesOnOrder: boolean | null;
  deliveryOn: string | null;
  reserveOn: string | null;
  planImmediately: boolean;
  reportToStijn: boolean;
  after: ServiceAfter;
};

function text(value: string | null | undefined, max: number): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed.slice(0, max) : null;
}

function flag(value: boolean | null | undefined): boolean {
  return value === true;
}

function optionalFlag(value: boolean | null | undefined): boolean | null {
  if (value === true) return true;
  if (value === false) return false;
  return null;
}

export function parseFlow(input: FlowInput): ParsedFlow {
  if (!isServiceFlow(input.flow)) throw new ServiceError("invalidFlow");
  const origin = input.origin.trim().toUpperCase();
  if (!isServiceOrigin(origin) || !originFits(input.flow, origin)) throw new ServiceError("invalidOrigin");
  const afterRaw = (input.after ?? "OPEN").trim().toUpperCase();
  if (!isServiceAfter(afterRaw) || !outcomeFits(input.flow, afterRaw)) throw new ServiceError("invalidAfter");
  const quoteNeeded = optionalFlag(input.quoteNeeded);
  let quoteRoute: ServiceQuoteRoute | null = null;
  if (quoteNeeded === true) {
    const route = (input.quoteRoute ?? "").trim().toUpperCase();
    if (!isQuoteRoute(route)) throw new ServiceError("invalidQuoteRoute");
    quoteRoute = route;
  }
  let peopleCount: number | null = null;
  if (input.peopleCount != null && input.peopleCount !== ("" as unknown)) {
    if (!Number.isInteger(input.peopleCount) || input.peopleCount < 1 || input.peopleCount > 20) {
      throw new ServiceError("peopleInvalid");
    }
    peopleCount = input.peopleCount;
  }
  let estimateMinutes: number | null = null;
  if (input.estimateMinutes != null) {
    if (!Number.isInteger(input.estimateMinutes) || input.estimateMinutes < 15 || input.estimateMinutes > 12 * 60) {
      throw new ServiceError("durationInvalid");
    }
    estimateMinutes = input.estimateMinutes;
  }
  const crewIds = Array.from(new Set((input.crewIds ?? []).map((id) => id.trim()).filter(Boolean))).slice(0, 12);
  const deliveryOn = text(input.deliveryOn, 10);
  if (deliveryOn && !DAY.test(deliveryOn)) throw new ServiceError("invalidDate");
  const articlesOnOrder = input.flow === "AFWERKING" ? optionalFlag(input.articlesOnOrder) : null;
  const reserveOn = articlesOnOrder === true && deliveryOn ? reserveDay(deliveryOn) : null;
  const partsNeeded = input.flow === "SERVICEOPDRACHT" ? optionalFlag(input.partsNeeded) : null;
  return {
    flow: input.flow,
    origin,
    problem: text(input.problem, 4000),
    projectId: text(input.projectId, 80),
    partsNeeded,
    partsDetail: partsNeeded === true ? text(input.partsDetail, 2000) : null,
    partsToOrder: partsNeeded === true ? optionalFlag(input.partsToOrder) : null,
    orderId: partsNeeded === true && input.partsToOrder === true ? text(input.orderId, 80) : (input.flow === "AFWERKING" ? text(input.orderId, 80) : null),
    quoteNeeded,
    quoteRoute,
    quoteId: quoteNeeded === true ? text(input.quoteId, 80) : null,
    peopleCount,
    crewIds,
    estimateMinutes,
    stelling: flag(input.stelling),
    kraan: flag(input.kraan),
    hoogwerker: flag(input.hoogwerker),
    spin: flag(input.spin),
    tvh: input.flow === "AFWERKING" ? flag(input.tvh) : false,
    deliveriesChecked: flag(input.deliveriesChecked),
    liftOrdered: liftOrder(flag(input.liftOrdered)).recorded,
    cranePlanned: flag(input.cranePlanned),
    regionPlanned: flag(input.regionPlanned),
    customerNotified: customerNotice(flag(input.customerNotified)).recorded,
    articlesOnOrder,
    deliveryOn: articlesOnOrder === true ? deliveryOn : null,
    reserveOn,
    planImmediately: input.flow === "AFWERKING" && articlesOnOrder === false && flag(input.planImmediately),
    reportToStijn: input.flow === "AFWERKING" ? warehouseMark(flag(input.reportToStijn)).visibleOnDossier : false,
    after: afterRaw,
  };
}

/** Wachtlijsttekst voor afwerking. Leeg als er nog niets in de planning hoort. */
export function finishHoldAssignment(input: { articlesOnOrder: boolean | null; reserveOn: string | null; planImmediately: boolean }): string | null {
  if (input.articlesOnOrder === true && input.reserveOn) {
    return `Afwerking onder voorbehoud ${input.reserveOn}. Niet afgesproken.`;
  }
  if (input.articlesOnOrder === false && input.planImmediately) {
    return "Afwerking meteen in te plannen. Artikelen niet in bestelling.";
  }
  return null;
}
