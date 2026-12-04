import type { ProjectScreenData } from "@/lib/sales/projects";
import {
  FINISHES,
  TRUCK_LABELS,
  WINDOW_SERIES,
  type CylinderId,
  type GlassDeliveryId,
  type GlassTypeId,
  type HandleId,
  type MotorDriveId,
  type PullId,
  type ShadingBrandId,
  type SlidingHandleId,
} from "@/lib/sales/project-overview";
import { planningCrewById } from "@/lib/sales/planning";

export type CoverLine = { label: string; value: string };

const GLASS_LABEL: Record<GlassTypeId, string> = {
  DUBBEL: "Dubbel",
  TRIEPEL: "Tripel",
  ANDERE: "Andere",
};

const GLASS_DELIVERY_LABEL: Record<GlassDeliveryId, string> = {
  WERF: "Werf",
  THIELEMANS: "Thielemans",
};

const MOTOR_LABEL: Record<MotorDriveId, string> = {
  IO: "IO",
  SWITCH: "Schakelaarbediend",
};

const BRAND_LABEL: Record<ShadingBrandId, string> = {
  HAROL: "Harol",
  RENSON: "Renson",
  ROMA: "Roma",
};

const HANDLE_LABEL: Record<HandleId, string> = {
  TOUCH: "Touch",
  HORIZON: "Horizon",
  OTHER: "Andere",
};

const PULL_LABEL: Record<PullId, string> = {
  REYNAERS: "Reynaers",
  PUSH_PULL: "Push Pull",
  FENEKO: "Feneko",
};

const CYLINDER_LABEL: Record<CylinderId, string> = {
  STANDARD: "Standaard",
  SECURITY: "Veiligheidscilinder",
};

const SLIDING_LABEL: Record<SlidingHandleId, string> = {
  CUP: "Kruk met komgreep",
  INSIDE_OUTSIDE: "Kruk binnen en buiten",
};

function clean(value: string | null | undefined): string {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

function day(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(value));
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}

function joinPlace(street: string, postal: string, city: string, country: string): string {
  const cityLine = [postal, city].filter(Boolean).join(" ");
  return [street, cityLine, country].filter(Boolean).join(", ");
}

function named<T extends string>(value: T | null | undefined, labels: Record<T, string>): string {
  if (!value || !(value in labels)) return "";
  return labels[value];
}

function push(lines: CoverLine[], label: string, value: string) {
  const text = clean(value);
  if (text) lines.push({ label, value: text });
}

/** Customer and project fields that are actually filled in. Empty fields stay off the page. */
export function werfficheCoverLines(project: ProjectScreenData): CoverLine[] {
  const lines: CoverLine[] = [];
  const address = project.customerAddress;
  push(lines, "Projectnaam", project.name ?? "");
  push(lines, "Projectnummer", project.projectNumber);
  push(lines, "Dossiernummer", project.dossierNumber ?? "");
  push(lines, "Klant", project.customerName ?? address.name ?? "");
  push(lines, "Klantadres", joinPlace(
    clean(address.street),
    clean(address.postalCode),
    clean(address.city),
    clean(address.country),
  ));
  push(lines, "Telefoon", address.phone ?? "");
  push(lines, "Gsm", address.mobile ?? "");
  push(lines, "E-mail", address.email ?? "");
  push(lines, "Btw", address.vat ?? "");
  push(lines, "Contactpersoon", project.contactName ?? "");
  push(lines, "Werfadres", joinPlace(
    clean(project.siteStreet),
    clean(project.sitePostalCode),
    clean(project.siteCity),
    clean(project.siteCountry),
  ));
  push(lines, "Projectleider", project.projectLeader ?? "");
  push(lines, "Verkoper", project.seller ?? "");
  const crew = project.installationCrew
    .map((id) => planningCrewById(id)?.name ?? "")
    .filter(Boolean)
    .join(", ");
  push(lines, "Plaatsingsploeg", crew);
  push(lines, "Opmeetdatum", day(project.measurementDate));
  push(lines, "Check-in at work", project.checkIn ?? "");
  const series = project.series
    .map((id) => WINDOW_SERIES.find((row) => row.id === id)?.label ?? "")
    .filter(Boolean)
    .join(", ");
  push(lines, "Reeks", series);
  push(lines, "Kleur ramen", project.frameColor ?? "");
  const glass = named(project.glassType, GLASS_LABEL);
  const glassNote = clean(project.glassNote);
  push(lines, "Glas", [glass, glassNote].filter(Boolean).join(" — "));
  push(lines, "Glaslevering", named(project.glassDelivery, GLASS_DELIVERY_LABEL));
  if (project.hasScreens) {
    push(lines, "Screens", [
      clean(project.screenFabric),
      named(project.screenMotor, MOTOR_LABEL),
      named(project.screenBrand, BRAND_LABEL),
    ].filter(Boolean).join(", ") || "Ja");
  }
  if (project.hasShutters) {
    push(lines, "Rolluiken", [
      clean(project.shutterSlat),
      named(project.shutterMotor, MOTOR_LABEL),
      named(project.shutterBrand, BRAND_LABEL),
    ].filter(Boolean).join(", ") || "Ja");
  }
  const handle = [named(project.handle, HANDLE_LABEL), clean(project.handleNote)].filter(Boolean).join(" — ");
  push(lines, "Krukken", handle);
  const pull = [named(project.pull, PULL_LABEL), clean(project.pullNote)].filter(Boolean).join(" — ");
  push(lines, "Trekker", pull);
  push(lines, "Cilinder", named(project.cylinder, CYLINDER_LABEL));
  if (project.cylinderKeyedAlike) push(lines, "Gelijksluitend", "Ja");
  push(lines, "Schuifraam kruk", named(project.slidingHandle, SLIDING_LABEL));
  if (project.slidingHandleButton) push(lines, "Knop voorzien", "Ja");
  push(lines, "EPB", project.techEpb ?? "");
  push(lines, "Akoestiek", project.techAcoustics ?? "");
  push(lines, "Lastenboek", project.techSpec ?? "");
  push(lines, "Vrachtwagen", project.truck ? TRUCK_LABELS[project.truck] : "");
  push(lines, "Hoogtewerker", project.aerialPlatform ?? "");
  push(lines, "Spin", project.spider ?? "");
  push(lines, "Verhuislift", project.movingLift ?? "");
  push(lines, "Parkeerverbod", project.parkingBan ?? "");
  if (project.trafficSigns) push(lines, "Verkeersborden", "Ja");
  const finishes = project.finishes
    .map((id) => FINISHES.find((row) => row.id === id)?.label ?? "")
    .filter(Boolean)
    .join(", ");
  push(lines, "Afwerkingen", finishes);
  if (project.chassisWorkDays != null) push(lines, "Geschatte werkdagen chassis", String(project.chassisWorkDays));
  if (project.glassWorkDays != null) push(lines, "Geschatte werkdagen glas", String(project.glassWorkDays));
  push(lines, "Plandatum chassis van", day(project.chassisPlanStart));
  push(lines, "Plandatum chassis tot", day(project.chassisPlanEnd));
  push(lines, "Plandatum glas van", day(project.glassPlanStart));
  push(lines, "Plandatum glas tot", day(project.glassPlanEnd));
  push(lines, "Opmerkingen / instructies", project.projectNotes ?? "");
  return lines;
}
