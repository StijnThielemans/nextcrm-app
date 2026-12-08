import { Prisma } from "@prisma/client";
import { prismadb } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz/session";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { projectLeaderNameForUser } from "./projectbox";
import { calendarDate } from "./dashboard-period";
import { buildDossierStepper, currentDossierStep, type DashboardStep } from "./dossier-step";
import { SalesError } from "./errors";
import { bestellingSentDate, orderMetaFromTags } from "@/lib/projectleiding/order-follow";
import { scopeNumbered } from "@/lib/projectleiding/werffoto-numbering";
import { formatProjectNumber, projectCreationAllowed, projectNumberYear } from "./project-number";
import { asDate, dateKey, workDaySpanUpdate } from "./planning";
import { alignOfficePlanWithMeasurement, applyWorkDaySpanCrew } from "./planning-data";
import {
  cylinderKeyedFor,
  glassNoteFor,
  handleNoteFor,
  knownFinishes,
  knownGlassType,
  knownInstallationCrew,
  knownSeries,
  parseCheckIn,
  parseChoice,
  parseProjectNotes,
  parseFinishes,
  parseFlag,
  parseGlassType,
  parseMeasurementDate,
  parseNote,
  parseSeries,
  pullNoteFor,
  TECH_MAX,
  CYLINDERS,
  GLASS_DELIVERIES,
  HANDLES,
  MOTOR_DRIVES,
  PULLS,
  SHADING_BRANDS,
  SLIDING_HANDLES,
  TRUCKS,
  type CylinderId,
  type FinishId,
  type GlassDeliveryId,
  type GlassTypeId,
  type HandleId,
  type MotorDriveId,
  type PullId,
  type ShadingBrandId,
  type SlidingHandleId,
  type TruckId,
  type WindowSeriesId,
} from "./project-overview";
import { parseWorkDays } from "./work-days";

type RawClient = { $queryRaw: <T = unknown>(query: Prisma.Sql) => Promise<T> };

/** Atomic yearly counter. The first project of a year gets sequence 1. */
export async function allocateProjectNumber(tx: RawClient, now: Date = new Date()): Promise<string> {
  const year = projectNumberYear(now);
  const rows = await tx.$queryRaw<{ counter: number }[]>(Prisma.sql`
    UPDATE "NumberSeries"
    SET "counter" = CASE WHEN "resetPolicy" = 'YEARLY' AND "currentYear" IS DISTINCT FROM ${year} THEN 1 ELSE "counter" + 1 END,
        "currentYear" = ${year},
        "updatedAt" = now()
    WHERE "id" = (
      SELECT "id" FROM "NumberSeries" WHERE "scope" = 'project' AND "isDefault" AND "active" ORDER BY "createdAt" LIMIT 1
    )
    RETURNING "counter"`);
  const row = rows[0];
  if (!row) throw new SalesError("noSeries");
  return formatProjectNumber(Number(row.counter), year);
}

function denyPartner(user: AuthzUser) {
  if (user.role === "partner") throw new SalesError("forbidden");
}

async function guardProjectWrite(user: AuthzUser, projectId: string) {
  try {
    await assertCanWriteOpportunity(user, projectId);
  } catch (error) {
    if (error instanceof AuthorizationError) throw new SalesError("forbidden");
    throw error;
  }
}

/** A projectleider sees every project. A verkoper stays on their own dossiers. */
function projectReadWhere(user: AuthzUser) {
  if (projectLeaderNameForUser(user)) return { deletedAt: null };
  return opportunityReadScopeWhere(user);
}

/** Same cells as an offertedossier row, plus the stored project leader. */
export type ProjectListRow = {
  id: string;
  projectNumber: string;
  dossierNumber: string | null;
  number: string | null;
  executionProjectNumber: string | null;
  name: string | null;
  status: string | null;
  stepLabel: string;
  customer: string | null;
  contactType: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  vat: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  seller: string | null;
  architectName: string | null;
  architectExternalId: string | null;
  projectGroup: string | null;
  requestDate: string | null;
  priceRequestDate: string | null;
  followUpDate: string | null;
  projectStreet: string | null;
  projectPostalCode: string | null;
  projectCity: string | null;
  projectCountry: string | null;
  createdAt: string | null;
  projectLeader: string | null;
};

function storedName(value: string | null | undefined) {
  const text = value?.trim() ?? "";
  return text || null;
}

export async function listProjects(user: AuthzUser): Promise<ProjectListRow[]> {
  denyPartner(user);
  const rows = await prismadb.crm_Opportunities.findMany({
    where: {
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      dossier_number: true,
      execution_project_number: true,
      name: true,
      dossier_status: true,
      request_date: true,
      price_request_date: true,
      follow_up_date: true,
      seller_name: true,
      architect_name: true,
      architect_external_id: true,
      project_group: true,
      project_street: true,
      project_postal_code: true,
      project_city: true,
      project_country: true,
      project_leader: true,
      project_created_at: true,
      assigned_account: {
        select: {
          name: true,
          account_role: true,
          email: true,
          office_phone: true,
          mobile_phone: true,
          vat: true,
          billing_street: true,
          billing_postal_code: true,
          billing_city: true,
        },
      },
      assigned_to_user: { select: { name: true } },
      quote_sends: { select: { sent_at: true }, orderBy: { sent_at: "desc" }, take: 1 },
      documents: {
        where: { document: { deletedAt: null } },
        select: { document_id: true },
        take: 1,
      },
    },
    orderBy: [{ project_created_at: "desc" }, { createdAt: "desc" }],
  });
  return rows.flatMap((row) => {
    if (!row.execution_project_number) return [];
    return [{
      id: row.id,
      projectNumber: row.execution_project_number,
      dossierNumber: row.dossier_number,
      number: row.dossier_number,
      executionProjectNumber: row.execution_project_number,
      name: row.name,
      status: row.dossier_status,
      stepLabel: buildDossierStepper({
        hasDocuments: row.documents.length > 0,
        sentAt: row.quote_sends[0]?.sent_at.toISOString() ?? null,
        status: row.dossier_status,
        projectCreated: true,
      }).currentLabel,
      customer: row.assigned_account?.name ?? null,
      contactType: row.assigned_account?.account_role ?? null,
      email: row.assigned_account?.email ?? null,
      phone: row.assigned_account?.office_phone ?? null,
      mobile: row.assigned_account?.mobile_phone ?? null,
      vat: row.assigned_account?.vat ?? null,
      street: row.assigned_account?.billing_street ?? null,
      postalCode: row.assigned_account?.billing_postal_code ?? null,
      city: row.assigned_account?.billing_city ?? null,
      seller: row.seller_name ?? row.assigned_to_user?.name ?? null,
      architectName: row.architect_name,
      architectExternalId: row.architect_external_id,
      projectGroup: row.project_group,
      requestDate: dayString(row.request_date),
      priceRequestDate: dayString(row.price_request_date),
      followUpDate: dayString(row.follow_up_date),
      projectStreet: row.project_street,
      projectPostalCode: row.project_postal_code,
      projectCity: row.project_city,
      projectCountry: row.project_country,
      createdAt: row.project_created_at?.toISOString() ?? null,
      projectLeader: storedName(row.project_leader),
    }];
  });
}

/** Projects already stored on this customer. A row exists only when it has a project number. */
export type AccountProjectRow = {
  id: string;
  projectNumber: string;
  name: string | null;
  status: DashboardStep;
};

export async function listProjectsForAccount(user: AuthzUser, accountId: string): Promise<AccountProjectRow[]> {
  denyPartner(user);
  const rows = await prismadb.crm_Opportunities.findMany({
    where: {
      is_dossier: true,
      account: accountId,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      execution_project_number: true,
      name: true,
      dossier_status: true,
      quote_sends: { select: { sent_at: true }, orderBy: { sent_at: "desc" }, take: 1 },
      documents: {
        where: { document: { deletedAt: null } },
        select: { document_id: true },
        take: 1,
      },
    },
    orderBy: [{ project_created_at: "desc" }, { createdAt: "desc" }],
  });
  return rows.flatMap((row) => {
    if (!row.execution_project_number) return [];
    return [{
      id: row.id,
      projectNumber: row.execution_project_number,
      name: row.name,
      status: currentDossierStep({
        hasDocuments: row.documents.length > 0,
        sentAt: row.quote_sends[0]?.sent_at.toISOString() ?? null,
        status: row.dossier_status,
        projectCreated: true,
      }),
    }];
  });
}

function dayString(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

function note(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text || null;
}

/**
 * Remark shown on an existing project. A remark already stored on the project stays,
 * so a later dossier edit does not replace it. An empty project copy shows the dossier
 * text and does not write that text onto the project.
 */
export function visibleProjectRemark(projectRemark: string | null | undefined, dossierRemark: string | null | undefined): string | null {
  return note(projectRemark) ?? note(dossierRemark);
}

function contactName(contact: { first_name: string | null; last_name: string | null } | undefined): string | null {
  if (!contact) return null;
  const name = [contact.first_name, contact.last_name].map((part) => part?.trim() ?? "").filter(Boolean).join(" ");
  return name || null;
}

function money(value: { toNumber?: () => number } | number | null | undefined): number | null {
  if (value == null) return null;
  return typeof value === "number" ? value : value.toNumber?.() ?? Number(value);
}

function joinParts(parts: readonly (string | null | undefined)[]): string {
  return parts.map((part) => part?.trim() ?? "").filter(Boolean).join(", ");
}

export type ProjectQuoteLine = {
  id: string;
  name: string;
  date: string | null;
  gross: number | null;
  won: boolean;
};

export type ProjectFollowUpLine = {
  id: string;
  at: string;
  channel: string;
  seller: string | null;
  note: string | null;
  original: boolean;
};

export type ProjectDocumentLine = {
  id: string;
  name: string;
  category: string | null;
  /** Set only for a bestelling or orderbevestiging that already has a follow status. */
  followStatus?: string | null;
  deliveryDate?: string | null;
  supplier?: string | null;
  costCategory?: string | null;
  orderLink?: string | null;
  pdfDate?: string | null;
  pdfPrice?: string | null;
  sentDate?: string | null;
};

/** One row on the projectleiding dashboard. Detail stays on the project page. */
export type ProjectBoardRow = {
  id: string;
  projectNumber: string;
  dossierNumber: string | null;
  name: string | null;
  status: string;
  customer: string | null;
  seller: string | null;
  projectLeader: string | null;
  createdAt: string | null;
};

export type ProjectDashboard = {
  projectCount: number;
  newThisMonth: number;
  wonWithoutProjectCount: number;
  wonWithoutProject: { id: string; number: string | null; name: string | null; customer: string | null; seller: string | null }[];
  projects: ProjectBoardRow[];
};

export async function getProjectDashboard(user: AuthzUser, now = new Date()): Promise<ProjectDashboard> {
  denyPartner(user);
  const monthKey = calendarDate(now).slice(0, 7);
  const waitingWhere = {
    is_dossier: true,
    dossier_status: "GEWONNEN" as const,
    execution_project_number: null,
    ...projectReadWhere(user),
  };
  const [rows, waitingCount, waiting] = await Promise.all([
    prismadb.crm_Opportunities.findMany({
      where: {
        is_dossier: true,
        execution_project_number: { not: null },
        ...projectReadWhere(user),
      },
      select: {
        id: true,
        execution_project_number: true,
        dossier_number: true,
        name: true,
        dossier_status: true,
        seller_name: true,
        project_leader: true,
        project_created_at: true,
        assigned_account: { select: { name: true } },
        assigned_to_user: { select: { name: true } },
        quote_sends: { select: { sent_at: true }, orderBy: { sent_at: "desc" }, take: 1 },
        documents: {
          where: { document: { deletedAt: null } },
          select: { document_id: true },
          take: 1,
        },
      },
      orderBy: [{ project_created_at: "desc" }, { createdAt: "desc" }],
    }),
    prismadb.crm_Opportunities.count({ where: waitingWhere }),
    prismadb.crm_Opportunities.findMany({
      where: waitingWhere,
      select: {
        id: true,
        dossier_number: true,
        name: true,
        seller_name: true,
        assigned_account: { select: { name: true } },
        assigned_to_user: { select: { name: true } },
      },
      orderBy: [{ won_at: "desc" }, { createdAt: "desc" }],
      take: 8,
    }),
  ]);
  const projects = rows.flatMap((row): ProjectBoardRow[] => {
    if (!row.execution_project_number) return [];
    return [{
      id: row.id,
      projectNumber: row.execution_project_number,
      dossierNumber: row.dossier_number,
      name: row.name,
      status: currentDossierStep({
        hasDocuments: row.documents.length > 0,
        sentAt: row.quote_sends[0]?.sent_at.toISOString() ?? null,
        status: row.dossier_status,
        projectCreated: true,
        now,
      }),
      seller: row.seller_name ?? row.assigned_to_user?.name ?? null,
      projectLeader: row.project_leader,
      customer: row.assigned_account?.name ?? null,
      createdAt: row.project_created_at?.toISOString() ?? null,
    }];
  });
  return {
    projectCount: projects.length,
    newThisMonth: projects.filter((row) => row.createdAt != null && calendarDate(new Date(row.createdAt)).startsWith(monthKey)).length,
    wonWithoutProjectCount: waitingCount,
    wonWithoutProject: waiting.map((row) => ({
      id: row.id,
      number: row.dossier_number,
      name: row.name,
      customer: row.assigned_account?.name ?? null,
      seller: row.seller_name ?? row.assigned_to_user?.name ?? null,
    })),
    projects,
  };
}

export type ProjectScreenQuote = {
  id: string;
  pdfId: string;
  name: string;
  date: string | null;
  gross: number | null;
  won: boolean;
};

export type ProjectScreenAddress = {
  name: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  vat: string | null;
  vatChoice: string | null;
  role: string | null;
};

/** One project page. Cells without a column stay off this object. */
export type ProjectScreenData = {
  id: string;
  projectNumber: string;
  dossierNumber: string | null;
  name: string | null;
  status: string;
  seller: string | null;
  projectLeader: string | null;
  series: WindowSeriesId[];
  glassType: GlassTypeId | null;
  glassNote: string | null;
  glassDelivery: GlassDeliveryId | null;
  measurementDate: string | null;
  checkIn: string | null;
  contactName: string | null;
  installationCrew: string[];
  truck: TruckId | null;
  parkingBan: string | null;
  aerialPlatform: string | null;
  spider: string | null;
  movingLift: string | null;
  finishes: FinishId[];
  trafficSigns: boolean;
  hasScreens: boolean;
  hasShutters: boolean;
  frameColor: string | null;
  screenFabric: string | null;
  screenMotor: MotorDriveId | null;
  screenBrand: ShadingBrandId | null;
  shutterSlat: string | null;
  shutterMotor: MotorDriveId | null;
  shutterBrand: ShadingBrandId | null;
  handle: HandleId | null;
  handleNote: string | null;
  pull: PullId | null;
  pullNote: string | null;
  cylinder: CylinderId | null;
  cylinderKeyedAlike: boolean;
  slidingHandle: SlidingHandleId | null;
  slidingHandleButton: boolean;
  techEpb: string | null;
  techAcoustics: string | null;
  techSpec: string | null;
  /** Whole days for later planning. Empty until someone fills them in. */
  chassisWorkDays: number | null;
  glassWorkDays: number | null;
  /** Calendar span for chassis and glass. Empty until a job is placed. */
  chassisPlanStart: string | null;
  chassisPlanEnd: string | null;
  glassPlanStart: string | null;
  glassPlanEnd: string | null;
  projectGroup: string | null;
  priceRequestDate: string | null;
  customerId: string | null;
  customerName: string | null;
  architectName: string | null;
  architectExternalId: string | null;
  customerAddress: ProjectScreenAddress;
  siteStreet: string | null;
  sitePostalCode: string | null;
  siteCity: string | null;
  siteCountry: string | null;
  /** The customer record stores one address. Billing uses that same street. */
  billingAddress: ProjectScreenAddress;
  projectNotes: string | null;
  /**
   * Opmerking on the project card. The copy made when the project was created wins.
   * When that copy is empty, this is the dossier remark, shown only — nothing is written back.
   */
  projectRemark: string | null;
  nextStep: string | null;
  quotes: ProjectScreenQuote[];
  documents: ProjectDocumentLine[];
  followUps: ProjectFollowUpLine[];
  /** A number already sits on a Fotos projectleiding photo of this project. */
  werffotoProjectUsed: boolean;
};

export async function getProjectScreen(user: AuthzUser, projectId: string): Promise<ProjectScreenData | null> {
  denyPartner(user);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      execution_project_number: true,
      dossier_number: true,
      name: true,
      dossier_status: true,
      seller_name: true,
      project_leader: true,
      series_choices: true,
      glass_type: true,
      glass_note: true,
      glass_delivery: true,
      measurement_date: true,
      check_in_at_work: true,
      truck: true,
      parking_ban: true,
      aerial_platform: true,
      spider: true,
      moving_lift: true,
      finishes: true,
      traffic_signs: true,
      has_screens: true,
      has_shutters: true,
      frame_color: true,
      screen_fabric: true,
      screen_motor: true,
      screen_brand: true,
      shutter_slat: true,
      shutter_motor: true,
      shutter_brand: true,
      handle_kind: true,
      handle_note: true,
      pull_kind: true,
      pull_note: true,
      cylinder_kind: true,
      cylinder_keyed_alike: true,
      sliding_handle: true,
      sliding_handle_button: true,
      tech_epb: true,
      tech_acoustics: true,
      tech_spec: true,
      planning_assignments: {
        where: { kind: "CHASSIS", item_id: null },
        select: { resource: true },
      },
      chassis_work_days: true,
      glass_work_days: true,
      chassis_plan_start: true,
      chassis_plan_end: true,
      glass_plan_start: true,
      glass_plan_end: true,
      project_group: true,
      architect_name: true,
      architect_external_id: true,
      price_request_date: true,
      request_date: true,
      project_street: true,
      project_postal_code: true,
      project_city: true,
      project_country: true,
      internal_notes: true,
      project_remark: true,
      dossier_remark: true,
      next_step: true,
      accepted_quote_id: true,
      assigned_account: {
        select: {
          id: true,
          name: true,
          email: true,
          office_phone: true,
          mobile_phone: true,
          vat: true,
          vat_choice: true,
          account_role: true,
          billing_street: true,
          billing_postal_code: true,
          billing_city: true,
          billing_country: true,
          contacts: {
            where: { deletedAt: null },
            select: { first_name: true, last_name: true },
            orderBy: { cratedAt: "asc" },
            take: 1,
          },
        },
      },
      assigned_to_user: { select: { name: true } },
      quote_sends: { select: { sent_at: true }, orderBy: { sent_at: "desc" }, take: 1 },
      quote_families: {
        orderBy: { createdAt: "asc" },
        select: {
          quotes: {
            where: { deletedAt: null },
            orderBy: { version: "asc" },
            select: {
              id: true,
              quote_date: true,
              total_bruto: true,
              won_at: true,
              pdf: { select: { id: true, document_name: true } },
            },
          },
        },
      },
      documents: {
        where: { document: { deletedAt: null } },
        select: {
          document: { select: { id: true, document_name: true, filing_category: true, document_system_type: true, status: true, tags: true, createdAt: true } },
        },
      },
      werffoto_numbering: { select: { photos: true } },
      channel_events: {
        orderBy: { occurred_at: "desc" },
        take: 8,
        select: {
          id: true,
          channel: true,
          occurred_at: true,
          note: true,
          is_original: true,
          seller: { select: { name: true } },
        },
      },
    },
  });
  if (!row?.execution_project_number) return null;
  const account = row.assigned_account;
  const customerAddress: ProjectScreenAddress = {
    name: account?.name ?? null,
    street: account?.billing_street ?? null,
    postalCode: account?.billing_postal_code ?? null,
    city: account?.billing_city ?? null,
    country: account?.billing_country ?? null,
    phone: account?.office_phone ?? null,
    mobile: account?.mobile_phone ?? null,
    email: account?.email ?? null,
    vat: account?.vat ?? null,
    vatChoice: account?.vat_choice ?? null,
    role: account?.account_role ?? null,
  };
  const documents = row.documents.map((link) => {
    const meta = orderMetaFromTags(link.document.tags);
    return {
      id: link.document.id,
      name: link.document.document_name,
      category: link.document.filing_category ?? link.document.document_system_type,
      followStatus: link.document.status,
      deliveryDate: meta.deliveryDate,
      supplier: meta.supplier,
      costCategory: meta.costCategory,
      orderLink: meta.orderLink,
      pdfDate: meta.pdfDate,
      pdfPrice: meta.pdfPrice,
      sentDate: link.document.filing_category === "BESTELLINGEN"
        ? bestellingSentDate(meta.sentDate, link.document.createdAt)
        : null,
    };
  });
  return {
    id: row.id,
    projectNumber: row.execution_project_number,
    dossierNumber: row.dossier_number,
    name: row.name,
    status: currentDossierStep({
      hasDocuments: documents.length > 0,
      sentAt: row.quote_sends[0]?.sent_at.toISOString() ?? null,
      status: row.dossier_status,
      projectCreated: true,
    }),
    seller: row.seller_name ?? row.assigned_to_user?.name ?? null,
    projectLeader: row.project_leader,
    series: knownSeries(row.series_choices),
    glassType: knownGlassType(row.glass_type),
    glassNote: note(row.glass_note),
    glassDelivery: parseChoice(row.glass_delivery, GLASS_DELIVERIES),
    measurementDate: dateKey(row.measurement_date),
    checkIn: note(row.check_in_at_work),
    contactName: contactName(account?.contacts[0]),
    installationCrew: knownInstallationCrew(row.planning_assignments.map((item) => item.resource)),
    truck: parseChoice(row.truck, TRUCKS),
    parkingBan: note(row.parking_ban),
    aerialPlatform: note(row.aerial_platform),
    spider: note(row.spider),
    movingLift: note(row.moving_lift),
    finishes: knownFinishes(row.finishes),
    trafficSigns: row.traffic_signs,
    hasScreens: row.has_screens,
    hasShutters: row.has_shutters,
    frameColor: note(row.frame_color),
    screenFabric: note(row.screen_fabric),
    screenMotor: parseChoice(row.screen_motor, MOTOR_DRIVES),
    screenBrand: parseChoice(row.screen_brand, SHADING_BRANDS),
    shutterSlat: note(row.shutter_slat),
    shutterMotor: parseChoice(row.shutter_motor, MOTOR_DRIVES),
    shutterBrand: parseChoice(row.shutter_brand, SHADING_BRANDS),
    handle: parseChoice(row.handle_kind, HANDLES),
    handleNote: note(row.handle_note),
    pull: parseChoice(row.pull_kind, PULLS),
    pullNote: note(row.pull_note),
    cylinder: parseChoice(row.cylinder_kind, CYLINDERS),
    cylinderKeyedAlike: row.cylinder_keyed_alike,
    slidingHandle: parseChoice(row.sliding_handle, SLIDING_HANDLES),
    slidingHandleButton: row.sliding_handle_button,
    techEpb: note(row.tech_epb),
    techAcoustics: note(row.tech_acoustics),
    techSpec: note(row.tech_spec),
    chassisWorkDays: row.chassis_work_days,
    glassWorkDays: row.glass_work_days,
    chassisPlanStart: dateKey(row.chassis_plan_start),
    chassisPlanEnd: dateKey(row.chassis_plan_end),
    glassPlanStart: dateKey(row.glass_plan_start),
    glassPlanEnd: dateKey(row.glass_plan_end),
    projectGroup: row.project_group,
    priceRequestDate: dayString(row.price_request_date) ?? dayString(row.request_date),
    customerId: account?.id ?? null,
    customerName: account?.name ?? null,
    architectName: row.architect_name,
    architectExternalId: row.architect_external_id,
    customerAddress,
    siteStreet: row.project_street,
    sitePostalCode: row.project_postal_code,
    siteCity: row.project_city,
    siteCountry: row.project_country,
    billingAddress: {
      ...customerAddress,
      phone: null,
      mobile: null,
      email: null,
    },
    projectNotes: row.internal_notes,
    projectRemark: visibleProjectRemark(row.project_remark, row.dossier_remark),
    nextStep: row.next_step,
    quotes: row.quote_families.flatMap((family) => family.quotes.map((quote) => ({
      id: quote.id,
      pdfId: quote.pdf.id,
      name: quote.pdf.document_name,
      date: dayString(quote.quote_date),
      gross: money(quote.total_bruto),
      won: quote.won_at != null || row.accepted_quote_id === quote.id,
    }))),
    documents,
    followUps: row.channel_events.map((event) => ({
      id: event.id,
      at: dayString(event.occurred_at) ?? "",
      channel: event.channel,
      seller: event.seller.name,
      note: event.note,
      original: event.is_original,
    })),
    werffotoProjectUsed: scopeNumbered(row.werffoto_numbering?.photos, documents, "projectleiding"),
  };
}

/** Stores the two planning durations. Prices, seller and project leader stay as they are. */
export async function setPlanningWorkDays(
  user: AuthzUser,
  projectId: string,
  input: { chassis: unknown; glass: unknown },
) {
  denyPartner(user);
  const chassis = parseWorkDays(input.chassis);
  const glass = parseWorkDays(input.glass);
  if (!projectLeaderNameForUser(user)) await guardProjectWrite(user, projectId);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      chassis_work_days: true,
      glass_work_days: true,
      chassis_plan_start: true,
      glass_plan_start: true,
    },
  });
  if (!row) throw new SalesError("notFound");
  if (row.chassis_work_days === chassis && row.glass_work_days === glass) return;
  const span = workDaySpanUpdate({
    chassis,
    glass,
    chassisStart: dateKey(row.chassis_plan_start),
    glassStart: dateKey(row.glass_plan_start),
  });
  await prismadb.crm_Opportunities.update({
    where: { id: projectId },
    data: {
      chassis_work_days: chassis,
      glass_work_days: glass,
      updatedBy: user.id,
      ...(span.chassisStart !== undefined
        ? { chassis_plan_start: span.chassisStart ? asDate(span.chassisStart) : null, chassis_plan_end: span.chassisEnd ? asDate(span.chassisEnd) : null }
        : {}),
      ...(span.glassStart !== undefined
        ? { glass_plan_start: span.glassStart ? asDate(span.glassStart) : null, glass_plan_end: span.glassEnd ? asDate(span.glassEnd) : null }
        : {}),
      ...(span.clearOffice ? { office_plan_start: null, office_plan_end: null } : {}),
    },
  });
  await applyWorkDaySpanCrew(projectId, span);
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [
      { field: "chassis_work_days", old: row.chassis_work_days, new: chassis },
      { field: "glass_work_days", old: row.glass_work_days, new: glass },
    ].filter((change) => change.old !== change.new),
    userId: user.id,
  });
}

/**
 * Stores the project dossier fields that this screen owns.
 * Only keys present on the input are written. The survey date also moves the existing binnendienst card.
 */
export async function setProjectOverview(
  user: AuthzUser,
  projectId: string,
  input: {
    series?: unknown;
    glass?: unknown;
    glassNote?: unknown;
    glassDelivery?: unknown;
    measurementDate?: unknown;
    checkIn?: unknown;
    truck?: unknown;
    parkingBan?: unknown;
    aerialPlatform?: unknown;
    spider?: unknown;
    movingLift?: unknown;
    finishes?: unknown;
    trafficSigns?: unknown;
    hasScreens?: unknown;
    hasShutters?: unknown;
    frameColor?: unknown;
    screenFabric?: unknown;
    screenMotor?: unknown;
    screenBrand?: unknown;
    shutterSlat?: unknown;
    shutterMotor?: unknown;
    shutterBrand?: unknown;
    handle?: unknown;
    handleNote?: unknown;
    pull?: unknown;
    pullNote?: unknown;
    cylinder?: unknown;
    cylinderKeyedAlike?: unknown;
    slidingHandle?: unknown;
    slidingHandleButton?: unknown;
    techEpb?: unknown;
    techAcoustics?: unknown;
    techSpec?: unknown;
    projectNotes?: unknown;
  },
) {
  denyPartner(user);
  const has = (key: keyof typeof input) => Object.prototype.hasOwnProperty.call(input, key);
  const series = has("series") ? parseSeries(input.series) : undefined;
  const glass = has("glass") ? parseGlassType(input.glass) : undefined;
  const glassNote = has("glassNote") ? parseNote(input.glassNote) : undefined;
  const glassDelivery = has("glassDelivery") ? parseChoice(input.glassDelivery, GLASS_DELIVERIES) : undefined;
  const measurementDate = has("measurementDate") ? parseMeasurementDate(input.measurementDate) : undefined;
  const checkIn = has("checkIn") ? parseCheckIn(input.checkIn) : undefined;
  const truck = has("truck") ? parseChoice(input.truck, TRUCKS) : undefined;
  const parkingBan = has("parkingBan") ? parseNote(input.parkingBan) : undefined;
  const aerialPlatform = has("aerialPlatform") ? parseNote(input.aerialPlatform) : undefined;
  const spider = has("spider") ? parseNote(input.spider) : undefined;
  const movingLift = has("movingLift") ? parseNote(input.movingLift) : undefined;
  const finishes = has("finishes") ? parseFinishes(input.finishes) : undefined;
  const trafficSigns = has("trafficSigns") ? parseFlag(input.trafficSigns) : undefined;
  const hasScreens = has("hasScreens") ? parseFlag(input.hasScreens) : undefined;
  const hasShutters = has("hasShutters") ? parseFlag(input.hasShutters) : undefined;
  const frameColor = has("frameColor") ? parseNote(input.frameColor) : undefined;
  const screenFabric = has("screenFabric") ? parseNote(input.screenFabric) : undefined;
  const screenMotor = has("screenMotor") ? parseChoice(input.screenMotor, MOTOR_DRIVES) : undefined;
  const screenBrand = has("screenBrand") ? parseChoice(input.screenBrand, SHADING_BRANDS) : undefined;
  const shutterSlat = has("shutterSlat") ? parseNote(input.shutterSlat) : undefined;
  const shutterMotor = has("shutterMotor") ? parseChoice(input.shutterMotor, MOTOR_DRIVES) : undefined;
  const shutterBrand = has("shutterBrand") ? parseChoice(input.shutterBrand, SHADING_BRANDS) : undefined;
  const handle = has("handle") ? parseChoice(input.handle, HANDLES) : undefined;
  const handleNote = has("handleNote") ? parseNote(input.handleNote) : undefined;
  const pull = has("pull") ? parseChoice(input.pull, PULLS) : undefined;
  const pullNote = has("pullNote") ? parseNote(input.pullNote) : undefined;
  const cylinder = has("cylinder") ? parseChoice(input.cylinder, CYLINDERS) : undefined;
  const cylinderKeyedAlike = has("cylinderKeyedAlike") ? parseFlag(input.cylinderKeyedAlike) : undefined;
  const slidingHandle = has("slidingHandle") ? parseChoice(input.slidingHandle, SLIDING_HANDLES) : undefined;
  const slidingHandleButton = has("slidingHandleButton") ? parseFlag(input.slidingHandleButton) : undefined;
  const techEpb = has("techEpb") ? parseNote(input.techEpb, TECH_MAX) : undefined;
  const techAcoustics = has("techAcoustics") ? parseNote(input.techAcoustics, TECH_MAX) : undefined;
  const techSpec = has("techSpec") ? parseNote(input.techSpec, TECH_MAX) : undefined;
  const projectNotes = has("projectNotes") ? parseProjectNotes(input.projectNotes) : undefined;
  const present = [
    series, glass, glassNote, glassDelivery, measurementDate, checkIn, truck, parkingBan, aerialPlatform, spider,
    movingLift, finishes, trafficSigns, hasScreens, hasShutters, frameColor, screenFabric, screenMotor, screenBrand, shutterSlat, shutterMotor,
    shutterBrand, handle, handleNote, pull, pullNote, cylinder, cylinderKeyedAlike, slidingHandle, slidingHandleButton,
    techEpb, techAcoustics, techSpec, projectNotes,
  ];
  if (present.every((value) => value === undefined)) return;
  if (!projectLeaderNameForUser(user)) await guardProjectWrite(user, projectId);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      series_choices: true,
      glass_type: true,
      glass_note: true,
      glass_delivery: true,
      measurement_date: true,
      check_in_at_work: true,
      truck: true,
      parking_ban: true,
      aerial_platform: true,
      spider: true,
      moving_lift: true,
      finishes: true,
      traffic_signs: true,
      has_screens: true,
      has_shutters: true,
      frame_color: true,
      screen_fabric: true,
      screen_motor: true,
      screen_brand: true,
      shutter_slat: true,
      shutter_motor: true,
      shutter_brand: true,
      handle_kind: true,
      handle_note: true,
      pull_kind: true,
      pull_note: true,
      cylinder_kind: true,
      cylinder_keyed_alike: true,
      sliding_handle: true,
      sliding_handle_button: true,
      tech_epb: true,
      tech_acoustics: true,
      tech_spec: true,
      internal_notes: true,
    },
  });
  if (!row) throw new SalesError("notFound");
  const data: Prisma.crm_OpportunitiesUpdateInput = {};
  const changes: { field: string; old: unknown; new: unknown }[] = [];
  const text = (field: string, current: string | null, next: string | null | undefined) => {
    if (next === undefined || note(current) === next) return;
    changes.push({ field, old: note(current), new: next });
    return next;
  };
  if (series !== undefined) {
    const current = knownSeries(row.series_choices);
    if (current.join("\0") !== series.join("\0")) {
      data.series_choices = { set: [...series] };
      changes.push({ field: "series_choices", old: current, new: series });
    }
  }
  const nextGlass = glass !== undefined ? glass : knownGlassType(row.glass_type);
  if (glass !== undefined && knownGlassType(row.glass_type) !== glass) {
    data.glass_type = glass;
    changes.push({ field: "glass_type", old: row.glass_type, new: glass });
  }
  if (glass !== undefined || glassNote !== undefined) {
    const stored = glassNoteFor(nextGlass, glassNote !== undefined ? glassNote : note(row.glass_note));
    const written = text("glass_note", row.glass_note, stored);
    if (written !== undefined) data.glass_note = written;
  }
  if (glassDelivery !== undefined && row.glass_delivery !== glassDelivery) {
    data.glass_delivery = glassDelivery;
    changes.push({ field: "glass_delivery", old: row.glass_delivery, new: glassDelivery });
  }
  if (measurementDate !== undefined && dateKey(row.measurement_date) !== measurementDate) {
    data.measurement_date = measurementDate ? asDate(measurementDate) : null;
    changes.push({ field: "measurement_date", old: dateKey(row.measurement_date), new: measurementDate });
  }
  const checkInText = text("check_in_at_work", row.check_in_at_work, checkIn);
  if (checkInText !== undefined) data.check_in_at_work = checkInText;
  if (truck !== undefined && row.truck !== truck) {
    data.truck = truck;
    changes.push({ field: "truck", old: row.truck, new: truck });
  }
  const parking = text("parking_ban", row.parking_ban, parkingBan);
  if (parking !== undefined) data.parking_ban = parking;
  const aerial = text("aerial_platform", row.aerial_platform, aerialPlatform);
  if (aerial !== undefined) data.aerial_platform = aerial;
  const spiderText = text("spider", row.spider, spider);
  if (spiderText !== undefined) data.spider = spiderText;
  const lift = text("moving_lift", row.moving_lift, movingLift);
  if (lift !== undefined) data.moving_lift = lift;
  if (finishes !== undefined && knownFinishes(row.finishes).join("\0") !== finishes.join("\0")) {
    data.finishes = { set: [...finishes] };
    changes.push({ field: "finishes", old: knownFinishes(row.finishes), new: finishes });
  }
  if (trafficSigns !== undefined && row.traffic_signs !== trafficSigns) {
    data.traffic_signs = trafficSigns;
    changes.push({ field: "traffic_signs", old: row.traffic_signs, new: trafficSigns });
  }
  if (hasScreens !== undefined && row.has_screens !== hasScreens) {
    data.has_screens = hasScreens;
    changes.push({ field: "has_screens", old: row.has_screens, new: hasScreens });
  }
  if (hasShutters !== undefined && row.has_shutters !== hasShutters) {
    data.has_shutters = hasShutters;
    changes.push({ field: "has_shutters", old: row.has_shutters, new: hasShutters });
  }
  const color = text("frame_color", row.frame_color, frameColor);
  if (color !== undefined) data.frame_color = color;
  const fabric = text("screen_fabric", row.screen_fabric, screenFabric);
  if (fabric !== undefined) data.screen_fabric = fabric;
  if (screenMotor !== undefined && row.screen_motor !== screenMotor) {
    data.screen_motor = screenMotor;
    changes.push({ field: "screen_motor", old: row.screen_motor, new: screenMotor });
  }
  if (screenBrand !== undefined && row.screen_brand !== screenBrand) {
    data.screen_brand = screenBrand;
    changes.push({ field: "screen_brand", old: row.screen_brand, new: screenBrand });
  }
  const slat = text("shutter_slat", row.shutter_slat, shutterSlat);
  if (slat !== undefined) data.shutter_slat = slat;
  if (shutterMotor !== undefined && row.shutter_motor !== shutterMotor) {
    data.shutter_motor = shutterMotor;
    changes.push({ field: "shutter_motor", old: row.shutter_motor, new: shutterMotor });
  }
  if (shutterBrand !== undefined && row.shutter_brand !== shutterBrand) {
    data.shutter_brand = shutterBrand;
    changes.push({ field: "shutter_brand", old: row.shutter_brand, new: shutterBrand });
  }
  const nextHandle = handle !== undefined ? handle : parseChoice(row.handle_kind, HANDLES);
  if (handle !== undefined && row.handle_kind !== handle) {
    data.handle_kind = handle;
    changes.push({ field: "handle_kind", old: row.handle_kind, new: handle });
  }
  if (handle !== undefined || handleNote !== undefined) {
    const stored = handleNoteFor(nextHandle, handleNote !== undefined ? handleNote : note(row.handle_note));
    const written = text("handle_note", row.handle_note, stored);
    if (written !== undefined) data.handle_note = written;
  }
  const nextPull = pull !== undefined ? pull : parseChoice(row.pull_kind, PULLS);
  if (pull !== undefined && row.pull_kind !== pull) {
    data.pull_kind = pull;
    changes.push({ field: "pull_kind", old: row.pull_kind, new: pull });
  }
  if (pull !== undefined || pullNote !== undefined) {
    const stored = pullNoteFor(nextPull, pullNote !== undefined ? pullNote : note(row.pull_note));
    const written = text("pull_note", row.pull_note, stored);
    if (written !== undefined) data.pull_note = written;
  }
  const nextCylinder = cylinder !== undefined ? cylinder : parseChoice(row.cylinder_kind, CYLINDERS);
  if (cylinder !== undefined && row.cylinder_kind !== cylinder) {
    data.cylinder_kind = cylinder;
    changes.push({ field: "cylinder_kind", old: row.cylinder_kind, new: cylinder });
  }
  if (cylinder !== undefined || cylinderKeyedAlike !== undefined) {
    const keyed = cylinderKeyedFor(nextCylinder, cylinderKeyedAlike ?? row.cylinder_keyed_alike);
    if (row.cylinder_keyed_alike !== keyed) {
      data.cylinder_keyed_alike = keyed;
      changes.push({ field: "cylinder_keyed_alike", old: row.cylinder_keyed_alike, new: keyed });
    }
  }
  if (slidingHandle !== undefined && row.sliding_handle !== slidingHandle) {
    data.sliding_handle = slidingHandle;
    changes.push({ field: "sliding_handle", old: row.sliding_handle, new: slidingHandle });
  }
  if (slidingHandleButton !== undefined && row.sliding_handle_button !== slidingHandleButton) {
    data.sliding_handle_button = slidingHandleButton;
    changes.push({ field: "sliding_handle_button", old: row.sliding_handle_button, new: slidingHandleButton });
  }
  const epb = text("tech_epb", row.tech_epb, techEpb);
  if (epb !== undefined) data.tech_epb = epb;
  const acoustics = text("tech_acoustics", row.tech_acoustics, techAcoustics);
  if (acoustics !== undefined) data.tech_acoustics = acoustics;
  const spec = text("tech_spec", row.tech_spec, techSpec);
  if (spec !== undefined) data.tech_spec = spec;
  const instructions = text("internal_notes", row.internal_notes, projectNotes);
  if (instructions !== undefined) data.internal_notes = instructions;
  if (changes.length > 0) {
    data.updatedBy = user.id;
    await prismadb.crm_Opportunities.update({ where: { id: projectId }, data });
    await writeAuditLog({
      entityType: "opportunity",
      entityId: projectId,
      action: "updated",
      changes,
      userId: user.id,
    });
  }
  if (measurementDate !== undefined) await alignOfficePlanWithMeasurement(projectId, measurementDate);
}

type LockedDossier = {
  id: string;
  dossier_status: string | null;
  execution_project_number: string | null;
  dossier_remark: string | null;
};

/**
 * Gives a won dossier its project number. Prices, seller and the other dossier fields stay as they are.
 * The dossier remark is copied onto the project only this once. A later edit on the dossier does not
 * overwrite that copy. A second call returns the number that was already given and leaves the remark.
 */
export async function createProjectFromWonDossier(
  user: AuthzUser,
  dossierId: string,
): Promise<{ id: string; number: string; created: boolean; remark: string | null }> {
  denyPartner(user);
  try {
    await assertCanWriteOpportunity(user, dossierId);
  } catch (error) {
    if (error instanceof AuthorizationError) throw new SalesError("forbidden");
    throw error;
  }
  const result = await prismadb.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<LockedDossier[]>(Prisma.sql`
      SELECT "id", "dossier_status", "execution_project_number", "dossier_remark"
      FROM "crm_Opportunities"
      WHERE "id" = ${dossierId}::uuid AND "is_dossier" = true AND "deletedAt" IS NULL
      FOR UPDATE
    `);
    const dossier = locked[0];
    if (!dossier) throw new SalesError("notFound");
    if (!projectCreationAllowed(dossier.dossier_status)) throw new SalesError("projectNotWon");
    if (dossier.execution_project_number) {
      return { id: dossier.id, number: dossier.execution_project_number, created: false, remark: null };
    }
    const remark = dossier.dossier_remark?.trim() || null;
    const number = await allocateProjectNumber(tx);
    await tx.crm_Opportunities.update({
      where: { id: dossier.id },
      data: {
        execution_project_number: number,
        project_created_at: new Date(),
        project_remark: remark,
        updatedBy: user.id,
      },
    });
    return { id: dossier.id, number, created: true, remark };
  });
  if (result.created) {
    await writeAuditLog({
      entityType: "opportunity",
      entityId: result.id,
      action: "updated",
      changes: [
        { field: "execution_project_number", old: null, new: result.number },
        { field: "project_remark", old: null, new: result.remark },
      ],
      userId: user.id,
    });
  }
  return result;
}
