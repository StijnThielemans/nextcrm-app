import { formatMinutes } from "@/lib/uren/prestaties";
import type { CalculatieOverzicht } from "./calculatie-overzicht";

export type CalculatieMetBestand = CalculatieOverzicht & { bestand: string | null };

export type NacalculatieBevestiging = {
  id: string;
  naam: string;
  tekst: string | null;
  centen: number | null;
};

export type Rendabel = "ja" | "nee" | "onbekend";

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
};

type BronDocument = {
  id: string;
  name: string;
  category: string | null;
  pdfPrice?: string | null;
};

/** Order confirmations only. A bestelling or leverbon is not a material cost. */
export function bevestigingenUitDocumenten(documents: readonly BronDocument[]) {
  return documents
    .filter((document) => document.category === "ORDERBEVESTIGING")
    .map((document) => ({ id: document.id, name: document.name, pdfPrice: document.pdfPrice ?? null }));
}

export function bouwNacalculatie(input: {
  overzicht: CalculatieMetBestand | CalculatieOverzicht | null;
  bevestigingen: readonly { id: string; name: string; pdfPrice: string | null }[];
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
  };
}

/** `1250.00` is euros with two decimals, as stored on an order confirmation. */
export function prijsCenten(value: string | null | undefined): number | null {
  if (!value || !/^\d+\.\d{2}$/.test(value)) return null;
  return Number(value.replace(".", ""));
}
