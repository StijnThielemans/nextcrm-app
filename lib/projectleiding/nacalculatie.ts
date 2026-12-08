import { formatMinutes } from "@/lib/uren/prestaties";
import type { CalculatieOverzicht } from "./calculatie-overzicht";
import { KOSTCATEGORIEEN, isKostcategorie, kostcategorieVanNaam, type Kostcategorie } from "./kostcategorie";

export type CalculatieMetBestand = CalculatieOverzicht & { bestand: string | null };

export type NacalculatieBevestiging = {
  id: string;
  naam: string;
  tekst: string | null;
  centen: number | null;
};

export type Rendabel = "ja" | "nee" | "onbekend";

/** Offerte and uitvoering for one cost category. A missing side stays null: no amount is filled in. */
export type NacalculatieCategorieRij = {
  categorie: Kostcategorie;
  offerteCenten: number | null;
  uitvoeringCenten: number | null;
  zonderPrijs: number;
};

/** A bestelling filed before a cost category existed. It stays visible, outside the six rows. */
export type NacalculatieZonderCategorie = {
  id: string;
  naam: string;
  centen: number | null;
};

export type NacalculatieView = {
  overzicht: CalculatieMetBestand | null;
  bevestigingen: NacalculatieBevestiging[];
  materiaalUitvoeringCenten: number;
  materiaalZonderPrijs: number;
  urenMinuten: number | null;
  urenLabel: string | null;
  /** Closed clock minutes, in hundredths of an hour. Null when nobody has clocked out. */
  urenHonderdsten: number | null;
  openInklok: boolean;
  /** Only set when the app already has an hourly rate. The overview rates are not reused here. */
  uurprijsCenten: number | null;
  materiaalBoven: boolean;
  urenBoven: boolean;
  rendabel: Rendabel;
  categorieen: NacalculatieCategorieRij[];
  zonderCategorie: NacalculatieZonderCategorie[];
};

type BronDocument = {
  id: string;
  name: string;
  category: string | null;
  pdfPrice?: string | null;
  costCategory?: string | null;
};

/** Order confirmations only. A bestelling or leverbon is not a material cost. */
export function bevestigingenUitDocumenten(documents: readonly BronDocument[]) {
  return documents
    .filter((document) => document.category === "ORDERBEVESTIGING")
    .map((document) => ({ id: document.id, name: document.name, pdfPrice: document.pdfPrice ?? null }));
}

/** Bestellingen, including ones that have no cost category yet. */
export function bestellingenUitDocumenten(documents: readonly BronDocument[]) {
  return documents
    .filter((document) => document.category === "BESTELLINGEN")
    .map((document) => ({
      id: document.id,
      name: document.name,
      pdfPrice: document.pdfPrice ?? null,
      costCategory: document.costCategory ?? null,
    }));
}

type BestellingBron = {
  id: string;
  name: string;
  pdfPrice: string | null;
  costCategory?: string | null;
};

export function bouwNacalculatie(input: {
  overzicht: CalculatieMetBestand | CalculatieOverzicht | null;
  bevestigingen: readonly { id: string; name: string; pdfPrice: string | null }[];
  bestellingen?: readonly BestellingBron[];
  minuten: number | null;
  openInklok: boolean;
  uurprijsCenten?: number | null;
}): NacalculatieView {
  const bevestigingen = input.bevestigingen.map((rij) => {
    const centen = prijsCenten(rij.pdfPrice);
    return {
      id: rij.id,
      naam: rij.name,
      tekst: centen == null ? null : rij.pdfPrice,
      centen,
    };
  });
  const metPrijs = bevestigingen.filter((rij) => rij.centen != null);
  const materiaalUitvoeringCenten = metPrijs.reduce((som, rij) => som + (rij.centen ?? 0), 0);
  const urenMinuten = input.minuten != null && input.minuten > 0 ? input.minuten : null;
  const urenHonderdsten = urenMinuten == null ? null : Math.round((urenMinuten * 100) / 60);
  const overzicht = input.overzicht ? { bestand: null, ...input.overzicht } : null;
  const bestellingen = input.bestellingen ?? [];
  const categorieen = KOSTCATEGORIEEN.map((categorie) => {
    const van = bestellingen.filter((rij) => {
      const gekozen = rij.costCategory?.trim();
      return isKostcategorie(gekozen) && gekozen === categorie;
    });
    const prijzen = van.map((rij) => prijsCenten(rij.pdfPrice)).filter((centen): centen is number => centen != null);
    return {
      categorie,
      offerteCenten: offerteVanCategorie(overzicht, categorie),
      uitvoeringCenten: prijzen.length === 0 ? null : prijzen.reduce((som, centen) => som + centen, 0),
      zonderPrijs: van.length - prijzen.length,
    };
  });
  const zonderCategorie = bestellingen
    .filter((rij) => !isKostcategorie(rij.costCategory?.trim()))
    .map((rij) => ({ id: rij.id, naam: rij.name, centen: prijsCenten(rij.pdfPrice) }));
  const materiaalBoven = overzicht != null && materiaalUitvoeringCenten > overzicht.materiaalNettoCenten;
  const urenBoven = overzicht?.urenHonderdsten != null && urenHonderdsten != null && urenHonderdsten > overzicht.urenHonderdsten;
  let rendabel: Rendabel = "onbekend";
  if (overzicht) rendabel = materiaalBoven || urenBoven ? "nee" : "ja";
  return {
    overzicht,
    bevestigingen,
    materiaalUitvoeringCenten,
    materiaalZonderPrijs: bevestigingen.length - metPrijs.length,
    urenMinuten,
    urenLabel: urenMinuten == null ? null : formatMinutes(urenMinuten),
    urenHonderdsten,
    openInklok: input.openInklok,
    uurprijsCenten: input.uurprijsCenten ?? null,
    materiaalBoven,
    urenBoven,
    rendabel,
    categorieen,
    zonderCategorie,
  };
}

/** Net price of the lines that count for this category. Null when the overview has no such line. */
function offerteVanCategorie(overzicht: CalculatieOverzicht | null, categorie: Kostcategorie): number | null {
  if (!overzicht) return null;
  const regels = overzicht.materiaal.filter((regel) => regel.teltMee && kostcategorieVanNaam(regel.naam) === categorie);
  if (regels.length === 0) return null;
  return regels.reduce((som, regel) => som + regel.netto.centen, 0);
}

/** `1250.00` is euros with two decimals, as stored on an order confirmation. */
export function prijsCenten(value: string | null | undefined): number | null {
  if (!value || !/^\d+\.\d{2}$/.test(value)) return null;
  return Number(value.replace(".", ""));
}
