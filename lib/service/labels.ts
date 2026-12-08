export const SERVICE_ORIGINS = ["EMAIL", "COLLEAGUE", "PHONE", "WHATSAPP", "PROJECT_LEADER", "SITE"] as const;
export type ServiceOrigin = (typeof SERVICE_ORIGINS)[number];

export const SERVICE_STATUSES = [
  "TE_BEOORDELEN",
  "IN_BEHANDELING",
  "WACHT_OP_PLANNING",
  "GEPLAND",
  "IN_UITVOERING",
  "AFGEROND",
  "GESLOTEN",
] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const SERVICE_PRIORITIES = ["LAAG", "NORMAAL", "HOOG", "DRINGEND"] as const;
export type ServicePriority = (typeof SERVICE_PRIORITIES)[number];

export const SERVICE_WARRANTIES = ["TE_BEOORDELEN", "ONDER_GARANTIE", "BETALEND"] as const;
export type ServiceWarranty = (typeof SERVICE_WARRANTIES)[number];

export const SERVICE_COMPONENTS = ["GLAS", "BESLAG", "SLOT", "PROFIEL"] as const;
export type ServiceComponent = (typeof SERVICE_COMPONENTS)[number];

export const SERVICE_PLAN_STATUSES = ["WACHTLIJST", "GEPLAND", "IN_UITVOERING", "AFGEROND"] as const;
export type ServicePlanStatus = (typeof SERVICE_PLAN_STATUSES)[number];

export const SERVICE_MAILBOX = "dienstnaverkoop@thielemans.be";

export const ORIGIN_LABEL: Record<ServiceOrigin, string> = {
  EMAIL: "Mail",
  COLLEAGUE: "Collega's",
  PHONE: "Telefonisch",
  WHATSAPP: "WhatsApp",
  PROJECT_LEADER: "Projectleider (verslag)",
  SITE: "Lopende werf",
};

export const STATUS_LABEL: Record<ServiceStatus, string> = {
  TE_BEOORDELEN: "Te beoordelen",
  IN_BEHANDELING: "In behandeling",
  WACHT_OP_PLANNING: "Wacht op planning",
  GEPLAND: "Gepland",
  IN_UITVOERING: "In uitvoering",
  AFGEROND: "Afgerond",
  GESLOTEN: "Gesloten",
};

/** One colour per dossier status. The map pins and the lists use the same set. */
export const STATUS_COLOR: Record<ServiceStatus, string> = {
  TE_BEOORDELEN: "#e53935",
  IN_BEHANDELING: "#8e24aa",
  WACHT_OP_PLANNING: "#fb8c00",
  GEPLAND: "#00897b",
  IN_UITVOERING: "#43a047",
  AFGEROND: "#6d4c41",
  GESLOTEN: "#546e7a",
};

export const PRIORITY_LABEL: Record<ServicePriority, string> = {
  LAAG: "Laag",
  NORMAAL: "Normaal",
  HOOG: "Hoog",
  DRINGEND: "Dringend",
};

export const WARRANTY_LABEL: Record<ServiceWarranty, string> = {
  TE_BEOORDELEN: "Te beoordelen",
  ONDER_GARANTIE: "Onder garantie",
  BETALEND: "Betalend",
};

export const COMPONENT_LABEL: Record<ServiceComponent, string> = {
  GLAS: "Glas",
  BESLAG: "Beslag",
  SLOT: "Slot",
  PROFIEL: "Profiel",
};

export const PLAN_LABEL: Record<ServicePlanStatus, string> = {
  WACHTLIJST: "Wachtlijst",
  GEPLAND: "Gepland",
  IN_UITVOERING: "In uitvoering",
  AFGEROND: "Afgerond",
};

export const SERVICE_ERROR_TEXT: Record<string, string> = {
  forbidden: "Je hebt geen toegang tot dit dossier.",
  notFound: "Dit dossier of project is niet gevonden.",
  titleRequired: "Vul een titel in.",
  customerRequired: "Kies een klant of maak een nieuwe klant.",
  projectMismatch: "Dit project hoort niet bij de gekozen klant.",
  invalidDate: "De datum klopt niet.",
  invalidOrigin: "Kies een herkomst.",
  invalidFlow: "Kies serviceopdracht of afwerking.",
  invalidQuoteRoute: "Kies zelf opmaken of dienst calculatie.",
  invalidAfter: "Kies wat er na de uitvoering gebeurt.",
  peopleInvalid: "Het aantal personen moet tussen 1 en 20 liggen.",
  orderMismatch: "Die bestelling hoort niet bij deze klant.",
  noAmount: "Er staan geen bedragen op de uren of de onderdelen. Er is geen conceptfactuur gemaakt.",
  invalidStatus: "Kies een status.",
  invalidPriority: "Kies een prioriteit.",
  invalidWarranty: "Kies een garantiebeoordeling.",
  invalidComponent: "Kies een onderdeel.",
  addressRequired: "Vul straat en gemeente van het interventieadres in.",
  assignmentRequired: "Vul de opdracht in.",
  durationInvalid: "De geschatte duur moet tussen 15 minuten en 12 uur liggen, en binnen de dag passen.",
  technicianRequired: "Kies een technieker.",
  clockInvalid: "Het tijdslot valt buiten de planningdag.",
  subjectRequired: "Vul het onderwerp van de mail in.",
  senderRequired: "Vul de afzender in.",
  emailRequired: "Een e-mailadres is verplicht.",
  nameRequired: "Vul de naam van de klant in.",
  phoneOrMobileRequired: "Vul een telefoon of gsm in.",
  vatChoiceRequired: "Kies een btw-regime.",
  roleRequired: "Kies of dit een klant of leverancier is.",
  fileInvalid: "Dit bestand kan niet bewaard worden.",
  positionRequired: "Vul een positienummer of een locatie in.",
  partRequired: "Vul het onderdeel in.",
  noSeries: "De nummerreeks voor dienst na verkoop ontbreekt.",
};

export function isServiceOrigin(value: string): value is ServiceOrigin {
  return (SERVICE_ORIGINS as readonly string[]).includes(value);
}

export function isServiceStatus(value: string): value is ServiceStatus {
  return (SERVICE_STATUSES as readonly string[]).includes(value);
}

export function isServicePriority(value: string): value is ServicePriority {
  return (SERVICE_PRIORITIES as readonly string[]).includes(value);
}

export function isServiceWarranty(value: string): value is ServiceWarranty {
  return (SERVICE_WARRANTIES as readonly string[]).includes(value);
}

export function isServiceComponent(value: string): value is ServiceComponent {
  return (SERVICE_COMPONENTS as readonly string[]).includes(value);
}

export function isServicePlanStatus(value: string): value is ServicePlanStatus {
  return (SERVICE_PLAN_STATUSES as readonly string[]).includes(value);
}
