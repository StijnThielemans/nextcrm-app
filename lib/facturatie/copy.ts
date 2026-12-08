import type { BillingLabels } from "@/components/facturatie/FacturatieScherm";
import type { FacturatieStap } from "@/lib/facturatie/scherm";

type Text = (key: string) => string;

const SCREENS: FacturatieStap[] = [
  "overzicht",
  "aanmaken",
  "afdrukken",
  "historie",
  "openstaand",
  "vervallen",
  "betaald",
  "ouderdom",
  "herinneringen",
  "terugkerend",
  "creditnota",
];

const COLUMNS = [
  "nummer",
  "omschrijving",
  "relatie",
  "datum",
  "vervaldatum",
  "bedrag",
  "valuta",
  "status",
  "openstaand",
  "betaald",
  "vervallen",
  "artikel",
  "aantal",
  "eenheid",
  "nettoprijs",
  "korting",
  "btw",
];

const TILES = ["openstaand", "betaald", "vervallen"];
const ACTIONS = ["opslaan", "proefafdruk", "afdrukken", "email", "volgen", "klant", "peppol", "kopie", "credit", "herinnering", "genereren"];

export function billingLabels(t: Text): BillingLabels {
  const title: BillingLabels["title"] = {};
  for (const id of SCREENS) title[id] = t(`screen.${id}`);
  const column: BillingLabels["column"] = {};
  for (const key of COLUMNS) column[key] = t(`column.${key}`);
  const tile: BillingLabels["tile"] = {};
  for (const key of TILES) tile[key] = t(`tile.${key}`);
  const action: BillingLabels["action"] = {};
  for (const key of ACTIONS) action[key] = t(`action.${key}`);
  return {
    exact: t("exact"),
    vorderingConcept: t("vorderingConcept"),
    serviceConcept: t("serviceConcept"),
    vorderingTotal: t("vorderingTotal"),
    title,
    column,
    tile,
    action,
  };
}
