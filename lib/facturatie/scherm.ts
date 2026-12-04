/**
 * Exact Online facturatie, as the screens stand in 2026.
 * Verkoop > Facturen > Verkoopfacturen, then the receivable views.
 * Labels and chrome only. No invoices, customers, or amounts.
 */

export const LEGE_BEDRAG = "—";

export const EXACT_KOPPELING =
  "De koppeling met Exact Online volgt later. Er staan hier nog geen facturen, klanten of bedragen.";

export type FacturatieStap =
  | "overzicht"
  | "aanmaken"
  | "afdrukken"
  | "historie"
  | "openstaand"
  | "vervallen"
  | "betaald"
  | "ouderdom"
  | "herinneringen"
  | "terugkerend"
  | "creditnota";

export type FacturatieKolom = { key: string; label: string };

export type FacturatieSchermDef = {
  id: FacturatieStap;
  title: string;
  /** Menu entry. Filters such as vervallen stay on the page strip. */
  menu: boolean;
  exact: boolean;
  pad: string;
  href: string;
  leeg: string;
  kolommen: FacturatieKolom[];
};

const factuurKolommen: FacturatieKolom[] = [
  { key: "nummer", label: "Factuurnummer" },
  { key: "omschrijving", label: "Omschrijving" },
  { key: "relatie", label: "Relatie" },
  { key: "datum", label: "Factuurdatum" },
  { key: "vervaldatum", label: "Vervaldatum" },
  { key: "bedrag", label: "Bedrag" },
  { key: "valuta", label: "Valuta" },
  { key: "status", label: "Status" },
];

const postKolommen: FacturatieKolom[] = [
  { key: "nummer", label: "Factuur" },
  { key: "relatie", label: "Klant" },
  { key: "datum", label: "Datum" },
  { key: "vervaldatum", label: "Vervaldatum" },
  { key: "openstaand", label: "Openstaand" },
  { key: "betaald", label: "Betaald" },
  { key: "vervallen", label: "Vervallen" },
];

export const FACTURATIE_SCHERMEN: FacturatieSchermDef[] = [
  {
    id: "overzicht",
    title: "Overzicht",
    menu: true,
    exact: true,
    pad: "Verkoop > Facturen > Verkoopfacturen > Overzicht",
    href: "/facturatie",
    leeg: "Nog geen conceptfacturen. Een opgeslagen factuur blijft een concept tot je haar afdrukt of verstuurt.",
    kolommen: factuurKolommen,
  },
  {
    id: "aanmaken",
    title: "Aanmaken",
    menu: true,
    exact: false,
    pad: "Verkoop > Facturen > Verkoopfacturen > Aanmaken",
    href: "/facturatie/aanmaken",
    leeg: "Nog geen factuurregel.",
    kolommen: [
      { key: "artikel", label: "Artikel" },
      { key: "omschrijving", label: "Omschrijving" },
      { key: "aantal", label: "Aantal" },
      { key: "eenheid", label: "Eenheid" },
      { key: "nettoprijs", label: "Nettoprijs" },
      { key: "korting", label: "Korting %" },
      { key: "btw", label: "Btw-code" },
      { key: "bedrag", label: "Bedrag" },
    ],
  },
  {
    id: "afdrukken",
    title: "Afdrukken",
    menu: true,
    exact: false,
    pad: "Verkoop > Facturen > Verkoopfacturen > Afdrukken",
    href: "/facturatie/afdrukken",
    leeg: "Geen facturen om af te drukken of te versturen. Definitief maken volgt met Exact.",
    kolommen: factuurKolommen,
  },
  {
    id: "historie",
    title: "Historie",
    menu: true,
    exact: false,
    pad: "Verkoop > Facturen > Verkoopfacturen > Historie",
    href: "/facturatie/historie",
    leeg: "Nog geen definitieve facturen. Die verschijnen hier na afdrukken of versturen.",
    kolommen: [
      ...factuurKolommen,
      { key: "uitvoer", label: "Uitvoer" },
    ],
  },
  {
    id: "openstaand",
    title: "Openstaande posten",
    menu: true,
    exact: false,
    pad: "Verkoop > Openstaande posten > Openstaande posten > Overzicht",
    href: "/facturatie/openstaand",
    leeg: "Geen openstaande posten. Een post ontstaat pas als een factuur definitief is, en verdwijnt als ze betaald is.",
    kolommen: postKolommen,
  },
  {
    id: "vervallen",
    title: "Vervallen",
    menu: false,
    exact: false,
    pad: "Verkoop > Openstaande posten > filter Achterstallig",
    href: "/facturatie/vervallen",
    leeg: "Geen vervallen posten.",
    kolommen: postKolommen,
  },
  {
    id: "betaald",
    title: "Betaald",
    menu: false,
    exact: false,
    pad: "Verkoop > Openstaande posten > betaalde posten",
    href: "/facturatie/betaald",
    leeg: "Geen betaalde facturen. In Exact verdwijnt een post uit de openstaande lijst zodra ze is afgeletterd.",
    kolommen: postKolommen,
  },
  {
    id: "ouderdom",
    title: "Ouderdomsanalyse",
    menu: true,
    exact: false,
    pad: "Verkoop > Openstaande posten > Openstaande posten > Ouderdomsanalyse",
    href: "/facturatie/ouderdom",
    leeg: "Geen posten in deze ouderdom.",
    kolommen: postKolommen,
  },
  {
    id: "herinneringen",
    title: "Herinneringen",
    menu: false,
    exact: false,
    pad: "Verkoop > Openstaande posten > Herinneringen",
    href: "/facturatie/herinneringen",
    leeg: "Geen herinneringen. Er is nog geen vervallen factuur om op te volgen.",
    kolommen: [
      { key: "nummer", label: "Factuur" },
      { key: "relatie", label: "Klant" },
      { key: "vervaldatum", label: "Vervaldatum" },
      { key: "laatste", label: "Laatste herinnering" },
      { key: "volgende", label: "Volgende herinnering" },
    ],
  },
  {
    id: "terugkerend",
    title: "Terugkerend",
    menu: false,
    exact: false,
    pad: "Verkoop > Facturen > Verkoopfacturen > Terugkerend",
    href: "/facturatie/terugkerend",
    leeg: "Nog geen vaste verkoopfacturen.",
    kolommen: [
      { key: "omschrijving", label: "Omschrijving" },
      { key: "relatie", label: "Relatie" },
      { key: "volgende", label: "Volgende generatie" },
    ],
  },
  {
    id: "creditnota",
    title: "Creditnota",
    menu: false,
    exact: false,
    pad: "Verkoop > Facturen > Creditnota",
    href: "/facturatie/creditnota",
    leeg: "Nog geen creditnota. Een verzonden factuur corrigeer je hiermee, niet door het bedrag te wijzigen.",
    kolommen: factuurKolommen,
  },
];

export const FACTUUR_FLOW: FacturatieStap[] = ["overzicht", "aanmaken", "afdrukken", "historie"];

export const POST_FLOW: FacturatieStap[] = ["openstaand", "vervallen", "betaald", "ouderdom", "herinneringen", "terugkerend", "creditnota"];

export const STATUS_TEGELS: { id: FacturatieStap; label: string }[] = [
  { id: "openstaand", label: "Openstaand" },
  { id: "betaald", label: "Betaald" },
  { id: "vervallen", label: "Vervallen" },
];

export const OUDERDOM_EMMERS = [
  "Niet vervallen",
  "1–30 dagen",
  "31–60 dagen",
  "61–90 dagen",
  "91–120 dagen",
  "Ouder dan 120 dagen",
];

export const FACTUUR_STATUSSEN = ["Concept", "Open", "Verwerkt", "Verzonden"];

export const ACTIES = {
  opslaan: "Nog niet opgeslagen. Een concept komt in het overzicht zodra Exact gekoppeld is.",
  proefafdruk: "Proefafdruk volgt later. Er is nog geen factuur om te tonen.",
  afdrukken: "Afdrukken maakt een factuur in Exact definitief. Die stap volgt later. Er wordt niets geboekt.",
  email: "E-mailen volgt later. Er wordt niets verstuurd.",
  volgen: "Verzend en volgen volgt later. Er wordt niets verstuurd.",
  klant: "Verzenden op de methode van de klant volgt later. Er wordt niets verstuurd.",
  peppol: "Peppol volgt later. Er wordt niets verstuurd.",
  kopie: "Kopie afdrukken volgt later. Er is nog geen definitieve factuur.",
  credit: "Een creditnota volgt later. Er is nog geen factuur om te corrigeren.",
  herinnering: "Een herinnering volgt later. Er wordt niets verstuurd.",
  genereren: "Facturen genereren uit vaste facturen volgt later.",
} as const;

export type FacturatieActie = keyof typeof ACTIES;

const STAPPEN = new Set<string>(FACTURATIE_SCHERMEN.map((scherm) => scherm.id));

export function facturatieScherm(id: string): FacturatieSchermDef | undefined {
  return FACTURATIE_SCHERMEN.find((scherm) => scherm.id === id);
}

export function isFacturatieStap(id: string): id is FacturatieStap {
  return STAPPEN.has(id);
}

export function isFacturatieActie(id: string): id is FacturatieActie {
  return Object.prototype.hasOwnProperty.call(ACTIES, id);
}
