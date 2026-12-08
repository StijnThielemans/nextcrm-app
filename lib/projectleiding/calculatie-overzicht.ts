import { docxDocumentXml } from "./docx-xml";

/** A euro amount as printed, plus integer cents. Nothing here is recalculated from another column. */
export type CalculatieBedrag = {
  tekst: string;
  centen: number;
};

export type CalculatieMateriaal = {
  naam: string;
  toelichting: string | null;
  netto: CalculatieBedrag;
  verkoop: CalculatieBedrag | null;
  /** False when a printed subtotal of the same group is the figure that counts. */
  teltMee: boolean;
};

export type CalculatieUurLabel = "productie" | "montage" | "werf";

export type CalculatieUur = {
  naam: string;
  label: CalculatieUurLabel;
  toelichting: string | null;
  urenTekst: string;
  urenHonderdsten: number;
  tariefTekst: string | null;
  tariefCenten: number | null;
  bedrag: CalculatieBedrag | null;
  verkoop: CalculatieBedrag | null;
};

/**
 * One ERPLUS calculatie-overzicht.
 * Bold totals are the sales figures. Material cost is the net column, without profit.
 * Hours stay the printed counts: productie, montage, and montage on site (Montage 02).
 */
export type CalculatieOverzicht = {
  projectnaam: string | null;
  bron: string | null;
  materiaal: CalculatieMateriaal[];
  materiaalNettoCenten: number;
  uren: {
    productie: CalculatieUur | null;
    montage: CalculatieUur | null;
    werf: CalculatieUur | null;
  };
  urenHonderdsten: number | null;
  verkoopTotaal: CalculatieBedrag | null;
};

type Alinea = { tekst: string; vet: boolean };
type Cel = Alinea[];

const UREN = /(\d{1,4}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?\s*h\b/i;
const TARIEF = /prijs\s*:\s*(\d{1,4}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?\s*€\s*\/\s*h/i;

export function centenTekst(centen: number): string {
  const teken = centen < 0 ? "-" : "";
  const abs = Math.abs(centen);
  const euro = String(Math.trunc(abs / 100));
  const cent = String(abs % 100).padStart(2, "0");
  const gegroepeerd = euro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${teken}${gegroepeerd},${cent}`;
}

export function urenTekstUitHonderdsten(honderdsten: number): string {
  const teken = honderdsten < 0 ? "-" : "";
  const abs = Math.abs(honderdsten);
  const heel = String(Math.trunc(abs / 100));
  const deel = String(abs % 100).padStart(2, "0");
  return `${teken}${heel},${deel}`;
}

/** Reads a calculatie-overzicht docx. Null when the file is not that overview. */
export function parseCalculatieOverzicht(bytes: Buffer): CalculatieOverzicht | null {
  const xml = docxDocumentXml(bytes);
  if (!xml) return null;
  for (const tabel of elementen(xml, "w:tbl")) {
    const overzicht = leesTabel(tabel);
    if (overzicht) return overzicht;
  }
  return null;
}

function leesTabel(tabel: string): CalculatieOverzicht | null {
  const rijen = elementen(tabel, "w:tr").map((rij) => elementen(rij, "w:tc").map(cel));
  const kop = rijen.findIndex((rij) => isKop(rij));
  if (kop < 0) return null;
  const kolommen = kopKolommen(rijen[kop] ?? []);
  let projectnaam: string | null = null;
  let bron: string | null = null;
  const materiaal: CalculatieMateriaal[] = [];
  const uren: CalculatieUur[] = [];
  let verkoopTotaal: CalculatieBedrag | null = null;
  let profielSubtotaal = false;

  for (let index = 0; index < kop; index += 1) {
    const tekst = rijTekst(rijen[index] ?? []);
    projectnaam ??= veld(tekst, /projectnaam\s*:\s*(.+)/i);
    bron ??= veld(tekst, /calculatie\s*:\s*(.+)/i);
  }

  for (const rij of rijen.slice(kop + 1)) {
    const tekst = rijTekst(rij);
    projectnaam ??= veld(tekst, /projectnaam\s*:\s*(.+)/i);
    bron ??= veld(tekst, /calculatie\s*:\s*(.+)/i);
    const naamCel = rij[kolommen.naam] ?? [];
    const naam = eersteTekst(naamCel);
    if (!naam) continue;
    const toelichting = restTekst(naamCel);
    const netto = bedragUitCel(rij[kolommen.netto] ?? []);
    const verkoop = vetBedragUitCel(rij[kolommen.totaal] ?? []);
    const soort = soortVan(naam);
    if (soort === "totaal") {
      if (verkoop) verkoopTotaal = verkoop;
      continue;
    }
    if (soort === "uren") {
      const label = uurLabel(naam);
      const urenGevonden = urenInRij(rij);
      if (!label || !urenGevonden) continue;
      const tarief = tariefUit(`${naam} ${toelichting ?? ""}`);
      uren.push({
        naam,
        label,
        toelichting,
        urenTekst: urenGevonden.tekst,
        urenHonderdsten: urenGevonden.honderdsten,
        tariefTekst: tarief?.tekst ?? null,
        tariefCenten: tarief?.centen ?? null,
        bedrag: netto,
        verkoop,
      });
      continue;
    }
    if (!netto) continue;
    if (soort === "subtotaal" && /profiel/i.test(naam)) profielSubtotaal = true;
    if (soort !== "materiaal" && soort !== "subtotaal") continue;
    if (soort === "subtotaal" && !/profiel/i.test(naam)) continue;
    materiaal.push({
      naam,
      toelichting,
      netto,
      verkoop,
      teltMee: true,
    });
  }

  if (materiaal.length === 0 && uren.length === 0) return null;
  for (const regel of materiaal) {
    if (profielSubtotaal && /profiel/i.test(regel.naam) && !norm(regel.naam).startsWith("totaal")) {
      regel.teltMee = false;
    }
  }
  const mee = materiaal.filter((regel) => regel.teltMee);
  const uurGroep = {
    productie: voegUren(uren.filter((regel) => regel.label === "productie")),
    montage: voegUren(uren.filter((regel) => regel.label === "montage")),
    werf: voegUren(uren.filter((regel) => regel.label === "werf")),
  };
  const uurDelen = [uurGroep.productie, uurGroep.montage, uurGroep.werf].filter((deel) => deel != null);
  return {
    projectnaam,
    bron,
    materiaal,
    materiaalNettoCenten: mee.reduce((som, regel) => som + regel.netto.centen, 0),
    uren: uurGroep,
    urenHonderdsten: uurDelen.length > 0 ? uurDelen.reduce((som, deel) => som + deel.urenHonderdsten, 0) : null,
    verkoopTotaal,
  };
}

function voegUren(regels: CalculatieUur[]): CalculatieUur | null {
  const eerste = regels[0];
  if (!eerste) return null;
  if (regels.length === 1) return eerste;
  const honderdsten = regels.reduce((som, regel) => som + regel.urenHonderdsten, 0);
  const bedragCenten = regels.every((regel) => regel.bedrag) ? regels.reduce((som, regel) => som + (regel.bedrag?.centen ?? 0), 0) : null;
  const verkoopCenten = regels.every((regel) => regel.verkoop) ? regels.reduce((som, regel) => som + (regel.verkoop?.centen ?? 0), 0) : null;
  return {
    ...eerste,
    urenTekst: regels.map((regel) => regel.urenTekst).join(" + "),
    urenHonderdsten: honderdsten,
    bedrag: bedragCenten == null ? null : { tekst: centenTekst(bedragCenten), centen: bedragCenten },
    verkoop: verkoopCenten == null ? null : { tekst: centenTekst(verkoopCenten), centen: verkoopCenten },
  };
}

function isKop(rij: Cel[]): boolean {
  const tekst = norm(rijTekst(rij));
  return tekst.includes("naam") && tekst.includes("nettoprijs") && tekst.includes("totaal");
}

function kopKolommen(rij: Cel[]) {
  const vind = (woord: string, fallback: number) => {
    const index = rij.findIndex((cel) => norm(cel.map((alinea) => alinea.tekst).join(" ")).includes(woord));
    return index >= 0 ? index : fallback;
  };
  return {
    naam: vind("naam", 0),
    netto: vind("nettoprijs", 3),
    totaal: vind("totaal", 5),
  };
}

type Soort = "materiaal" | "uren" | "subtotaal" | "totaal" | "nota";

function soortVan(naam: string): Soort {
  const n = norm(naam);
  if (n === "totaal") return "totaal";
  if (n.startsWith("totaal")) return "subtotaal";
  if (uurLabel(naam)) return "uren";
  if (/profiel|beslag|toebehoren|rubber|\bglas\b|zonder winst/.test(n)) return "materiaal";
  return "nota";
}

/** Montage 02 in an ERPLUS export is montage on site. */
export function uurLabel(naam: string): CalculatieUurLabel | null {
  const n = norm(naam);
  if (n === "productie" || n.startsWith("productie ")) return "productie";
  if (/^montage\s*0*2\b/.test(n) || n.includes("werf") || n.includes("plaatsing")) return "werf";
  if (n === "montage" || n.startsWith("montage ")) return "montage";
  return null;
}

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function rijTekst(rij: Cel[]): string {
  return rij.map((cel) => cel.map((alinea) => alinea.tekst).join(" ")).join(" ");
}

function eersteTekst(cel: Cel): string {
  return cel.map((alinea) => alinea.tekst.trim()).find((tekst) => tekst.length > 0) ?? "";
}

function restTekst(cel: Cel): string | null {
  const stukken = cel.map((alinea) => alinea.tekst.trim()).filter((tekst) => tekst.length > 0).slice(1);
  return stukken.length > 0 ? stukken.join(" ") : null;
}

function veld(tekst: string, patroon: RegExp): string | null {
  const match = patroon.exec(tekst);
  const waarde = match?.[1]?.trim();
  return waarde ? waarde : null;
}

function bedragUitCel(cel: Cel): CalculatieBedrag | null {
  for (const alinea of cel) {
    const gevonden = bedragen(alinea.tekst);
    if (gevonden[0]) return gevonden[0];
  }
  return null;
}

function vetBedragUitCel(cel: Cel): CalculatieBedrag | null {
  for (const alinea of cel) {
    if (!alinea.vet) continue;
    const gevonden = bedragen(alinea.tekst);
    if (gevonden[0]) return gevonden[0];
  }
  return null;
}

function urenInRij(rij: Cel[]): { tekst: string; honderdsten: number } | null {
  for (const cel of rij) {
    for (const alinea of cel) {
      const match = UREN.exec(alinea.tekst);
      if (!match) continue;
      const heel = Number(match[1]?.replace(/\./g, "") ?? "0");
      const deel = Number((match[2] ?? "0").padEnd(2, "0").slice(0, 2));
      if (!Number.isFinite(heel) || !Number.isFinite(deel)) continue;
      return { tekst: match[0].replace(/\s+/g, " "), honderdsten: heel * 100 + deel };
    }
  }
  return null;
}

function tariefUit(tekst: string): { tekst: string; centen: number } | null {
  const match = TARIEF.exec(tekst);
  if (!match) return null;
  const heel = Number(match[1]?.replace(/\./g, "") ?? "");
  const deel = Number((match[2] ?? "0").padEnd(2, "0").slice(0, 2));
  if (!Number.isFinite(heel) || !Number.isFinite(deel)) return null;
  return { tekst: match[0].replace(/\s+/g, " "), centen: heel * 100 + deel };
}

function bedragen(tekst: string): CalculatieBedrag[] {
  const uit: CalculatieBedrag[] = [];
  const bedrag = /([+-])?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?!\s*(?:%|h\b))/gi;
  for (const match of tekst.matchAll(bedrag)) {
    const heel = Number(match[2]?.replace(/\./g, "") ?? "");
    const deelTekst = match[3];
    const deel = Number((deelTekst ?? "0").padEnd(2, "0").slice(0, 2));
    if (!Number.isInteger(heel) || !Number.isInteger(deel)) continue;
    const teken = match[1] === "-" ? -1 : 1;
    uit.push({ tekst: match[0].trim().replace(/\s+/g, " "), centen: teken * (heel * 100 + deel) });
  }
  return uit;
}

function cel(xml: string): Cel {
  return elementen(xml, "w:p").map((alinea) => {
    const runs = elementen(alinea, "w:r").map((run) => ({
      tekst: teksten(run),
      vet: runIsVet(run),
    })).filter((run) => run.tekst.length > 0);
    return {
      tekst: runs.map((run) => run.tekst).join(""),
      vet: runs.some((run) => run.vet && run.tekst.trim().length > 0),
    };
  }).filter((alinea) => alinea.tekst.trim().length > 0);
}

function teksten(runXml: string): string {
  const stukken: string[] = [];
  const re = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
  for (const match of runXml.matchAll(re)) stukken.push(xmlTekst(match[1] ?? ""));
  return stukken.join("");
}

function runIsVet(runXml: string): boolean {
  const pr = /<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/.exec(runXml);
  if (!pr) return false;
  const b = /<w:b(?:\s[^>]*)?\/>/.exec(pr[0]);
  if (!b) return false;
  const val = /\bw:val="([^"]*)"/.exec(b[0]);
  if (!val) return true;
  return val[1] !== "0" && val[1] !== "false" && val[1] !== "off";
}

function xmlTekst(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, "&");
}

function elementen(xml: string, tag: string): string[] {
  const uit: string[] = [];
  const open = `<${tag}`;
  const close = `</${tag}>`;
  let cursor = 0;
  while (cursor < xml.length) {
    const start = indexOpen(xml, cursor, open, tag);
    if (start < 0) break;
    let depth = 1;
    let at = start + open.length;
    while (depth > 0) {
      const nextOpen = indexOpen(xml, at, open, tag);
      const nextClose = xml.indexOf(close, at);
      if (nextClose < 0) return uit;
      if (nextOpen >= 0 && nextOpen < nextClose) {
        depth += 1;
        at = nextOpen + open.length;
      } else {
        depth -= 1;
        at = nextClose + close.length;
        if (depth === 0) uit.push(xml.slice(start, at));
      }
    }
    cursor = at;
  }
  return uit;
}

function indexOpen(xml: string, from: number, open: string, tag: string): number {
  let at = from;
  while (at < xml.length) {
    const found = xml.indexOf(open, at);
    if (found < 0) return -1;
    const next = xml[found + tag.length + 1];
    if (next === ">" || next === " " || next === "/" || next === "\n" || next === "\t") return found;
    at = found + open.length;
  }
  return -1;
}
