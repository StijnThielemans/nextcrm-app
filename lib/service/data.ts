import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { VoorbeeldFactuur } from "@/lib/facturatie/voorbeelden";
import { prismadb } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz/session";
import { isManagerOrAdmin } from "@/lib/authz/roles";
import { accountReadScopeWhere, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { allocateNumber } from "@/lib/orders/numbering";
import { OrderError } from "@/lib/orders/types";
import { isAccountRole, isVatChoice, type AccountRole, type VatChoice } from "@/lib/sales/aanvraag-fields";
import { asDate, dateKey, jobId, planningColleagueName, type PlanningJobDraft, type ServiceQueueCard } from "@/lib/sales/planning";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import { ServiceError } from "./errors";
import {
  conceptFromAmounts,
  finishHoldAssignment,
  lineAmountCent,
  parseFlow,
  regionFromPostal,
  reserveDay,
  statusForOutcome,
  type BillLine,
  type FlowInput,
  type FlowOrderChoice,
  type FlowQuoteChoice,
  type FlowSheet,
  type ServiceAfter,
  type ServiceFlow,
  type ServiceQuoteRoute,
} from "./flow";
import { pickDossierAddress, type MapDossierInput } from "./kaart";
import {
  COMPONENT_LABEL,
  isServiceComponent,
  isServiceOrigin,
  isServiceStatus,
  ORIGIN_LABEL,
  PLAN_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  WARRANTY_LABEL,
  type ServiceComponent,
  type ServiceOrigin,
  type ServicePlanStatus,
  type ServicePriority,
  type ServiceStatus,
  type ServiceWarranty,
} from "./labels";
import {
  approvalDecision,
  approvalKey,
  assertProjectCustomer,
  brusselsToday,
  executionProjectClosed,
  formatDuration,
  interventionAddress,
  isOpenStatus,
  nationalPhone,
  openCount,
  optionalDay,
  optionalText,
  parseOrigin,
  parsePriority,
  parseStatus,
  parseWarranty,
  plannedAppointment,
  projectPositionChoices,
  requireDay,
  requireText,
  scheduleWindow,
  sortOpenFirst,
  statusAfterApproval,
  statusAfterReturn,
  statusAfterSchedule,
  type DashboardBucket,
  type VisitStamp,
} from "./rules";

type Tx = Parameters<Parameters<typeof prismadb.$transaction>[0]>[0];

function denyPartner(user: AuthzUser) {
  if (user.role === "partner") throw new ServiceError("forbidden");
}

function seesEveryDossier(user: AuthzUser) {
  return isManagerOrAdmin(user) || Boolean(projectLeaderNameForUser(user));
}

function serviceWhere(user: AuthzUser): Prisma.crm_ServiceDossiersWhereInput {
  denyPartner(user);
  if (seesEveryDossier(user)) return {};
  return { account: accountReadScopeWhere(user) };
}

function projectWhere(user: AuthzUser): Prisma.crm_OpportunitiesWhereInput {
  if (projectLeaderNameForUser(user)) return { deletedAt: null };
  return opportunityReadScopeWhere(user);
}

const customerSelect = {
  id: true,
  name: true,
  company_id: true,
  email: true,
  office_phone: true,
  mobile_phone: true,
  billing_street: true,
  billing_postal_code: true,
  billing_city: true,
} satisfies Prisma.crm_AccountsSelect;

export type CustomerHit = {
  id: string;
  name: string;
  number: string | null;
  email: string | null;
  phone: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
};

function customerHit(row: Prisma.crm_AccountsGetPayload<{ select: typeof customerSelect }>): CustomerHit {
  return {
    id: row.id,
    name: row.name,
    number: row.company_id,
    email: row.email,
    phone: row.office_phone || row.mobile_phone,
    street: row.billing_street,
    postalCode: row.billing_postal_code,
    city: row.billing_city,
  };
}

export type ProjectHit = {
  id: string;
  number: string;
  name: string | null;
  customerId: string | null;
  customerName: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
  closed: boolean;
};

export type ServiceRow = {
  id: string;
  number: string;
  reportedAt: string;
  title: string;
  origin: ServiceOrigin;
  originLabel: string;
  status: ServiceStatus;
  statusLabel: string;
  priority: ServicePriority;
  priorityLabel: string;
  customerId: string;
  customer: string;
  projectId: string | null;
  projectNumber: string | null;
  assigneeId: string | null;
  assignee: string | null;
  nextAction: string | null;
  followUpDate: string | null;
  city: string | null;
  appointment: string | null;
};

export type NewServiceCustomer = {
  name: string;
  email: string;
  phone: string;
  mobile: string;
  street: string;
  postalCode: string;
  city: string;
  country?: string;
  vat: string;
  vatChoice: string;
  role: string;
};

export type ServiceFileInput = {
  key: string;
  size: number;
  mimeType: string;
  fileName: string;
};

function personName(person: { name: string | null; email: string | null; account_name?: string | null } | null): string | null {
  if (!person) return null;
  return planningColleagueName({ name: person.name, accountName: person.account_name, email: person.email });
}

function dayString(value: Date | null | undefined): string | null {
  return dateKey(value);
}

async function assertAccount(user: AuthzUser, accountId: string) {
  const where = seesEveryDossier(user)
    ? { id: accountId, deletedAt: null }
    : { id: accountId, ...accountReadScopeWhere(user) };
  const row = await prismadb.crm_Accounts.findFirst({ where, select: { id: true, name: true } });
  if (!row) throw new ServiceError("forbidden");
  return row;
}

async function visibleProject(user: AuthzUser, projectId: string) {
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectWhere(user),
    },
    select: {
      id: true,
      account: true,
      name: true,
      execution_project_number: true,
      dossier_status: true,
      project_street: true,
      project_postal_code: true,
      project_city: true,
      project_country: true,
      assigned_account: { select: { id: true, name: true } },
    },
  });
  if (!row?.execution_project_number) throw new ServiceError("notFound");
  return row;
}

async function visibleDossier(user: AuthzUser, dossierId: string) {
  const row = await prismadb.crm_ServiceDossiers.findFirst({
    where: { id: dossierId, ...serviceWhere(user) },
    select: { id: true, status: true, account_id: true, opportunity_id: true },
  });
  if (!row) throw new ServiceError("notFound");
  return row;
}

async function requireUser(id: string | null | undefined, code: string): Promise<string | null> {
  const value = id?.trim() || null;
  if (!value) return null;
  const row = await prismadb.users.findFirst({ where: { id: value, banned: false }, select: { id: true } });
  if (!row) throw new ServiceError(code);
  return row.id;
}

function history(tx: Tx, dossierId: string, message: string, userId: string, interventionId?: string) {
  return tx.crm_ServiceHistory.create({
    data: {
      dossier_id: dossierId,
      intervention_id: interventionId,
      message,
      createdBy: userId,
    },
  });
}

export async function searchCustomers(user: AuthzUser, rawQuery: string): Promise<CustomerHit[]> {
  denyPartner(user);
  const query = rawQuery.trim().slice(0, 80);
  if (query.length < 2) return [];
  const rows = await prismadb.crm_Accounts.findMany({
    where: {
      AND: [
        accountReadScopeWhere(seesEveryDossier(user) ? { ...user, role: "admin" } : user),
        {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { company_id: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
            { office_phone: { contains: query, mode: "insensitive" } },
            { mobile_phone: { contains: query, mode: "insensitive" } },
            { vat: { contains: query, mode: "insensitive" } },
          ],
        },
      ],
    },
    select: customerSelect,
    orderBy: { name: "asc" },
    take: 8,
  });
  return rows.map(customerHit);
}

export async function suggestCustomers(user: AuthzUser, email: string, phone: string): Promise<CustomerHit[]> {
  denyPartner(user);
  const mail = email.trim().toLowerCase();
  const digits = nationalPhone(phone);
  if (!mail.includes("@") && digits.length < 8) return [];
  const ids = await prismadb.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM "crm_Accounts"
    WHERE "deletedAt" IS NULL
      AND (
        (${mail} <> '' AND position('@' in ${mail}) > 0 AND lower(coalesce("email", '')) = ${mail})
        OR (${digits} <> '' AND length(${digits}) >= 8 AND (
          regexp_replace(coalesce("office_phone", ''), '\\D', '', 'g') LIKE '%' || ${digits}
          OR regexp_replace(coalesce("mobile_phone", ''), '\\D', '', 'g') LIKE '%' || ${digits}
        ))
      )
    LIMIT 8
  `);
  if (!ids.length) return [];
  const scope = seesEveryDossier(user) ? { deletedAt: null } : accountReadScopeWhere(user);
  const rows = await prismadb.crm_Accounts.findMany({
    where: { id: { in: ids.map((row) => row.id) }, ...scope },
    select: customerSelect,
    take: 8,
  });
  return rows.map(customerHit);
}

export async function searchProjects(user: AuthzUser, rawQuery: string): Promise<ProjectHit[]> {
  denyPartner(user);
  const query = rawQuery.trim().slice(0, 80);
  if (query.length < 2) return [];
  const rows = await prismadb.crm_Opportunities.findMany({
    where: {
      AND: [
        { is_dossier: true, execution_project_number: { not: null }, ...projectWhere(user) },
        {
          OR: [
            { execution_project_number: { contains: query } },
            { name: { contains: query, mode: "insensitive" } },
            { project_city: { contains: query, mode: "insensitive" } },
            { project_street: { contains: query, mode: "insensitive" } },
            { assigned_account: { name: { contains: query, mode: "insensitive" } } },
          ],
        },
      ],
    },
    select: {
      id: true,
      name: true,
      execution_project_number: true,
      dossier_status: true,
      account: true,
      project_street: true,
      project_postal_code: true,
      project_city: true,
      project_country: true,
      assigned_account: { select: { name: true } },
    },
    orderBy: [{ project_created_at: "desc" }, { createdAt: "desc" }],
    take: 8,
  });
  return rows.flatMap((row) => {
    if (!row.execution_project_number) return [];
    return [{
      id: row.id,
      number: row.execution_project_number,
      name: row.name,
      customerId: row.account,
      customerName: row.assigned_account?.name ?? null,
      street: row.project_street,
      postalCode: row.project_postal_code,
      city: row.project_city,
      country: row.project_country,
      closed: executionProjectClosed(row.dossier_status),
    }];
  });
}

export async function listAssignees(user: AuthzUser): Promise<{ id: string; name: string }[]> {
  denyPartner(user);
  const rows = await prismadb.users.findMany({
    where: { banned: false },
    select: { id: true, name: true, email: true, account_name: true },
    orderBy: [{ name: "asc" }, { email: "asc" }],
  });
  return rows.flatMap((row) => {
    const name = personName(row);
    return name ? [{ id: row.id, name }] : [];
  });
}

async function createCustomer(tx: Tx, user: AuthzUser, input: NewServiceCustomer): Promise<string> {
  const name = requireText(input.name, "nameRequired", 200);
  if (!isAccountRole(input.role)) throw new ServiceError("roleRequired");
  const role: AccountRole = input.role;
  const email = input.email?.trim() || "";
  if (!email.includes("@")) throw new ServiceError("emailRequired");
  const phone = optionalText(input.phone, 40);
  const mobile = optionalText(input.mobile, 40);
  if (!phone && !mobile) throw new ServiceError("phoneOrMobileRequired");
  const street = requireText(input.street, "addressRequired", 200);
  const postalCode = requireText(input.postalCode, "addressRequired", 20);
  const city = requireText(input.city, "addressRequired", 80);
  if (!isVatChoice(input.vatChoice)) throw new ServiceError("vatChoiceRequired");
  const vatChoice: VatChoice = input.vatChoice;
  const account = await tx.crm_Accounts.create({
    data: {
      v: 0,
      name,
      email,
      office_phone: phone,
      mobile_phone: mobile,
      vat: optionalText(input.vat, 32),
      billing_street: street,
      billing_postal_code: postalCode,
      billing_city: city,
      billing_country: input.country?.trim() || "BE",
      account_role: role,
      vat_choice: vatChoice,
      type: role === "SUPPLIER" ? "Supplier" : role === "BOTH" ? "Customer and supplier" : "Customer",
      status: "Active",
      assigned_to: user.id,
      createdBy: user.id,
    },
    select: { id: true, name: true },
  });
  await tx.crm_Contacts.create({
    data: {
      v: 0,
      last_name: name,
      email,
      office_phone: phone,
      mobile_phone: mobile,
      accountsIDs: account.id,
      assigned_to: user.id,
      createdBy: user.id,
    },
  });
  return account.id;
}

export async function createServiceDossier(user: AuthzUser, input: {
  reportedAt?: string;
  accountId?: string;
  customer?: NewServiceCustomer;
  projectId?: string | null;
  origin: string;
  title: string;
  description?: string;
  street?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  assigneeId?: string | null;
  priority?: string;
  nextAction?: string;
  followUpDate?: string | null;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  emailId?: string | null;
}): Promise<{ id: string; number: string }> {
  denyPartner(user);
  if (!isServiceOrigin(input.origin)) throw new ServiceError("invalidOrigin");
  const title = requireText(input.title, "titleRequired", 200);
  const reportedAt = requireDay(input.reportedAt?.trim() || brusselsToday());
  const priority = parsePriority(input.priority?.trim() || "NORMAAL");
  const followUp = optionalDay(input.followUpDate);
  const assigneeId = await requireUser(input.assigneeId, "notFound");
  const projectId = input.projectId?.trim() || null;
  let accountId = input.accountId?.trim() || "";
  if (!accountId && !input.customer) throw new ServiceError("customerRequired");
  if (accountId) await assertAccount(user, accountId);
  const linkedProject = projectId ? await visibleProject(user, projectId) : null;

  const created = await prismadb.$transaction(async (tx) => {
    if (!accountId) {
      accountId = await createCustomer(tx, user, input.customer!);
    }
    if (linkedProject) assertProjectCustomer(linkedProject.account, accountId);
    let number: string;
    try {
      number = (await allocateNumber(tx, "service")).number;
    } catch (error) {
      if (error instanceof OrderError) throw new ServiceError(error.code === "noSeries" ? "noSeries" : "notFound");
      throw error;
    }
    const dossier = await tx.crm_ServiceDossiers.create({
      data: {
        number,
        reported_at: asDate(reportedAt),
        account_id: accountId,
        opportunity_id: projectId,
        origin: input.origin as ServiceOrigin,
        title,
        description: optionalText(input.description),
        street: optionalText(input.street, 200),
        postal_code: optionalText(input.postalCode, 20),
        city: optionalText(input.city, 80),
        country: optionalText(input.country, 80),
        status: "TE_BEOORDELEN",
        assignee_id: assigneeId,
        priority,
        next_action: optionalText(input.nextAction, 500),
        follow_up_date: followUp ? asDate(followUp) : null,
        warranty: "TE_BEOORDELEN",
        contact_name: optionalText(input.contactName, 200),
        contact_phone: optionalText(input.contactPhone, 40),
        contact_email: optionalText(input.contactEmail, 200),
        createdBy: user.id,
        updatedBy: user.id,
      },
      select: { id: true, number: true },
    });
    await history(tx, dossier.id, `Dossier ${dossier.number} aangemaakt via ${ORIGIN_LABEL[input.origin as ServiceOrigin]}.`, user.id);
    if (input.emailId) await attachMailboxEmail(tx, user, dossier.id, input.emailId);
    return dossier;
  });

  if (input.customer && !input.accountId?.trim()) {
    await writeAuditLog({
      entityType: "account",
      entityId: accountId,
      action: "created",
      changes: [{ field: "name", old: null, new: input.customer.name.trim() }],
      userId: user.id,
    });
  }
  await writeAuditLog({
    entityType: "service_dossier",
    entityId: created.id,
    action: "created",
    changes: [{ field: "number", old: null, new: created.number }],
    userId: user.id,
  });
  return created;
}

async function attachMailboxEmail(tx: Tx, user: AuthzUser, dossierId: string, emailId: string) {
  const email = await tx.email.findFirst({
    where: { id: emailId, userId: user.id, isDeleted: false },
    select: { id: true, subject: true, fromName: true, fromEmail: true },
  });
  if (!email) throw new ServiceError("notFound");
  const existing = await tx.crm_ServiceEmails.findFirst({
    where: { dossier_id: dossierId, email_id: email.id },
    select: { id: true },
  });
  if (existing) return existing.id;
  const row = await tx.crm_ServiceEmails.create({
    data: {
      dossier_id: dossierId,
      subject: email.subject?.trim() || "(geen onderwerp)",
      from_name: email.fromName,
      from_email: email.fromEmail,
      email_id: email.id,
      createdBy: user.id,
    },
    select: { id: true },
  });
  await history(tx, dossierId, `E-mail toegevoegd: ${email.subject?.trim() || email.fromEmail || "mail"}.`, user.id);
  return row.id;
}

export async function linkMailboxEmail(user: AuthzUser, dossierId: string, emailId: string) {
  await visibleDossier(user, dossierId);
  await prismadb.$transaction((tx) => attachMailboxEmail(tx, user, dossierId, emailId));
}

const listSelect = {
  id: true,
  number: true,
  reported_at: true,
  title: true,
  origin: true,
  status: true,
  priority: true,
  next_action: true,
  follow_up_date: true,
  city: true,
  account: { select: { id: true, name: true } },
  project: { select: { id: true, execution_project_number: true } },
  assignee: { select: { id: true, name: true, email: true, account_name: true } },
  interventions: { select: { plan_day: true, start_minutes: true, status: true } },
} satisfies Prisma.crm_ServiceDossiersSelect;

type ListRow = Prisma.crm_ServiceDossiersGetPayload<{ select: typeof listSelect }>;

function toServiceRow(row: ListRow, today = brusselsToday()): ServiceRow {
  const visits: VisitStamp[] = row.interventions.map((visit) => ({
    day: dayString(visit.plan_day),
    startMinutes: visit.start_minutes,
    status: visit.status,
  }));
  return {
    id: row.id,
    number: row.number,
    reportedAt: dayString(row.reported_at) ?? "",
    title: row.title,
    origin: row.origin,
    originLabel: ORIGIN_LABEL[row.origin],
    status: row.status,
    statusLabel: STATUS_LABEL[row.status],
    priority: row.priority,
    priorityLabel: PRIORITY_LABEL[row.priority],
    customerId: row.account.id,
    customer: row.account.name,
    projectId: row.project?.id ?? null,
    projectNumber: row.project?.execution_project_number ?? null,
    assigneeId: row.assignee?.id ?? null,
    assignee: personName(row.assignee),
    nextAction: row.next_action,
    followUpDate: dayString(row.follow_up_date),
    city: row.city,
    appointment: plannedAppointment(visits, today),
  };
}

export async function listServiceDossiers(user: AuthzUser, filter: {
  q?: string;
  status?: string;
  origin?: string;
  assigneeId?: string;
  priority?: string;
  followUp?: string;
  bucket?: string;
}): Promise<ServiceRow[]> {
  const today = brusselsToday();
  const q = filter.q?.trim().slice(0, 80) ?? "";
  const where: Prisma.crm_ServiceDossiersWhereInput = { ...serviceWhere(user) };
  if (filter.status && isServiceStatus(filter.status)) where.status = filter.status;
  if (filter.origin && isServiceOrigin(filter.origin)) where.origin = filter.origin;
  if (filter.priority && filter.priority !== "") {
    if (!["LAAG", "NORMAAL", "HOOG", "DRINGEND"].includes(filter.priority)) throw new ServiceError("invalidPriority");
    where.priority = filter.priority as ServicePriority;
  }
  if (filter.assigneeId) where.assignee_id = filter.assigneeId;
  if (filter.followUp === "late") where.follow_up_date = { lt: asDate(today) };
  else if (filter.followUp === "today") where.follow_up_date = asDate(today);
  else if (filter.followUp && /^\d{4}-\d{2}-\d{2}$/.test(filter.followUp)) where.follow_up_date = asDate(requireDay(filter.followUp));
  if (q) {
    where.OR = [
      { number: { contains: q, mode: "insensitive" } },
      { street: { contains: q, mode: "insensitive" } },
      { postal_code: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { account: { name: { contains: q, mode: "insensitive" } } },
      { project: { execution_project_number: { contains: q } } },
    ];
  }
  const bucket = serviceBucketWhere(filter.bucket ?? "", today);
  if (bucket) where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), bucket];
  const rows = await prismadb.crm_ServiceDossiers.findMany({
    where,
    select: listSelect,
    orderBy: SERVICE_LIST_ORDER,
  });
  return rows.map((row) => toServiceRow(row, today));
}

const OPEN_SERVICE: Prisma.crm_ServiceDossiersWhereInput = { status: { notIn: ["AFGEROND", "GESLOTEN"] } };

const SERVICE_LIST_ORDER: Prisma.crm_ServiceDossiersOrderByWithRelationInput[] = [
  { follow_up_date: { sort: "asc", nulls: "last" } },
  { reported_at: "desc" },
  { id: "asc" },
];

/** Bucket filters run in the query, over every dossier, in a stable order. */
export function serviceBucketWhere(bucket: string, today: string): Prisma.crm_ServiceDossiersWhereInput | null {
  const day = asDate(today);
  if (bucket === "beoordelen") return { status: "TE_BEOORDELEN" };
  if (bucket === "vandaag") return { AND: [OPEN_SERVICE, { follow_up_date: day }] };
  if (bucket === "telaat") return { AND: [OPEN_SERVICE, { follow_up_date: { lt: day } }] };
  if (bucket === "wacht") {
    return {
      OR: [
        { status: "WACHT_OP_PLANNING" },
        { interventions: { some: { status: "WACHTLIJST" } } },
      ],
    };
  }
  if (bucket === "vandaag-interventie") {
    return { interventions: { some: { plan_day: day, status: { in: ["GEPLAND", "IN_UITVOERING"] } } } };
  }
  return null;
}

export async function listOpenMapDossiers(user: AuthzUser): Promise<MapDossierInput[]> {
  const rows = await prismadb.crm_ServiceDossiers.findMany({
    where: { ...serviceWhere(user), status: { notIn: ["AFGEROND", "GESLOTEN"] } },
    select: {
      id: true,
      number: true,
      title: true,
      description: true,
      status: true,
      street: true,
      postal_code: true,
      city: true,
      country: true,
      account: { select: { name: true } },
      assignee: { select: { name: true, email: true, account_name: true } },
      interventions: {
        select: {
          id: true,
          assignment: true,
          street: true,
          postal_code: true,
          city: true,
          country: true,
          status: true,
        },
        orderBy: { queued_at: "desc" },
      },
    },
    orderBy: { reported_at: "desc" },
  });
  return rows.filter((row) => isOpenStatus(row.status)).map((row) => {
    const address = pickDossierAddress(
      { street: row.street, postalCode: row.postal_code, city: row.city, country: row.country },
      row.interventions.map((visit) => ({
        street: visit.street,
        postalCode: visit.postal_code,
        city: visit.city,
        country: visit.country,
        finished: visit.status === "AFGEROND",
      })),
    );
    return {
      id: row.id,
      number: row.number,
      title: row.title,
      description: row.description,
      status: row.status,
      statusLabel: STATUS_LABEL[row.status],
      customer: row.account.name,
      assignee: personName(row.assignee),
      ...address,
      visits: row.interventions.map((visit) => ({
        id: visit.id,
        title: visit.assignment,
        status: visit.status,
        statusLabel: PLAN_LABEL[visit.status],
        street: visit.street,
        postalCode: visit.postal_code,
        city: visit.city,
        country: visit.country,
      })),
    };
  });
}

export type ServiceBlock = {
  rows: ServiceRow[];
  openCount: number;
};

export async function serviceBlockForAccount(user: AuthzUser, accountId: string): Promise<ServiceBlock> {
  await assertAccount(user, accountId);
  const rows = await prismadb.crm_ServiceDossiers.findMany({
    where: { account_id: accountId },
    select: listSelect,
  });
  const mapped = sortOpenFirst(rows.map((row) => toServiceRow(row)));
  return { rows: mapped, openCount: openCount(mapped) };
}

export async function serviceBlockForProject(user: AuthzUser, projectId: string): Promise<ServiceBlock> {
  await visibleProject(user, projectId);
  const rows = await prismadb.crm_ServiceDossiers.findMany({
    where: { opportunity_id: projectId },
    select: listSelect,
  });
  const mapped = sortOpenFirst(rows.map((row) => toServiceRow(row)));
  return { rows: mapped, openCount: openCount(mapped) };
}

export type DashboardModel = {
  today: string;
  cards: { id: DashboardBucket; label: string; count: number }[];
  work: ServiceRow[];
};

export async function serviceDashboard(user: AuthzUser, bucket?: string): Promise<DashboardModel> {
  const today = brusselsToday();
  const scope = serviceWhere(user);
  const cards: { id: DashboardBucket; label: string }[] = [
    { id: "beoordelen", label: "Te beoordelen" },
    { id: "vandaag", label: "Vandaag op te volgen" },
    { id: "telaat", label: "Te laat" },
    { id: "wacht", label: "Wacht op planning" },
    { id: "vandaag-interventie", label: "Interventies vandaag" },
  ];
  const counts = await Promise.all(cards.map((card) => prismadb.crm_ServiceDossiers.count({
    where: { AND: [scope, serviceBucketWhere(card.id, today) ?? {}] },
  })));
  const selected = bucket ? serviceBucketWhere(bucket, today) : null;
  const rows = await prismadb.crm_ServiceDossiers.findMany({
    where: { AND: [scope, selected ?? OPEN_SERVICE] },
    select: listSelect,
    orderBy: SERVICE_LIST_ORDER,
    take: 40,
  });
  return {
    today,
    cards: cards.map((card, index) => ({ ...card, count: counts[index] ?? 0 })),
    work: rows.map((row) => toServiceRow(row, today)),
  };
}

export type ServicePositionView = {
  id: string;
  number: string | null;
  location: string | null;
  component: ServiceComponent | null;
  componentLabel: string | null;
  note: string | null;
};

export type ServiceDetail = ServiceRow & {
  description: string | null;
  street: string | null;
  postalCode: string | null;
  country: string | null;
  warranty: ServiceWarranty;
  warrantyLabel: string;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  internalNotes: string | null;
  positions: ServicePositionView[];
  projectPositions: string[];
  emails: { id: string; subject: string; fromName: string | null; fromEmail: string | null; linked: boolean }[];
  files: { id: string; name: string; kind: "PHOTO" | "DOCUMENT"; href: string; positionId: string | null; interventionId: string | null }[];
  interventions: {
    id: string;
    assignment: string;
    durationMinutes: number;
    durationLabel: string;
    status: ServicePlanStatus;
    statusLabel: string;
    city: string | null;
    street: string | null;
    postalCode: string | null;
    country: string | null;
    day: string | null;
    startMinutes: number | null;
    technician: string | null;
    appointment: string | null;
    workDone: string | null;
    report: string | null;
    parts: { id: string; name: string; quantity: string | null }[];
  }[];
  history: { id: string; message: string; at: string }[];
  sheet: FlowSheet;
  orders: FlowOrderChoice[];
  quotes: FlowQuoteChoice[];
  costs: {
    minutes: number;
    parts: { name: string; quantity: string | null }[];
    priced: { label: string; amountCent: number }[];
  };
};

export async function getServiceDossier(user: AuthzUser, dossierId: string): Promise<ServiceDetail | null> {
  denyPartner(user);
  const row = await prismadb.crm_ServiceDossiers.findFirst({
    where: { id: dossierId, ...serviceWhere(user) },
    select: {
      ...listSelect,
      description: true,
      street: true,
      postal_code: true,
      country: true,
      warranty: true,
      contact_name: true,
      contact_phone: true,
      contact_email: true,
      internal_notes: true,
      opportunity_id: true,
      flow: true,
      problem: true,
      parts_needed: true,
      parts_detail: true,
      parts_to_order: true,
      order_id: true,
      quote_needed: true,
      quote_route: true,
      quote_id: true,
      people_count: true,
      crew_ids: true,
      estimate_minutes: true,
      need_stelling: true,
      need_kraan: true,
      need_hoogwerker: true,
      need_spin: true,
      need_tvh: true,
      deliveries_checked: true,
      lift_ordered: true,
      crane_planned: true,
      region_planned: true,
      customer_notified: true,
      articles_on_order: true,
      delivery_on: true,
      reserve_on: true,
      plan_immediately: true,
      report_to_stijn: true,
      after_result: true,
      factuur: { select: { id: true, nummer: true, status: true } },
      linked_order: {
        select: {
          lines: {
            select: { productName: true, quantity: true, unitPrice: true, lineTotal: true, vatRate: true },
            orderBy: { position: "asc" },
          },
        },
      },
      positions: { orderBy: { createdAt: "asc" } },
      emails: { orderBy: { createdAt: "desc" }, select: { id: true, subject: true, from_name: true, from_email: true, email_id: true } },
      attachments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          kind: true,
          position_id: true,
          intervention_id: true,
          document: { select: { id: true, document_name: true } },
        },
      },
      interventions: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          assignment: true,
          duration_minutes: true,
          status: true,
          city: true,
          street: true,
          postal_code: true,
          country: true,
          plan_day: true,
          start_minutes: true,
          work_done: true,
          report: true,
          technician: { select: { name: true, email: true, account_name: true } },
          parts: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, quantity: true } },
        },
      },
      history: { orderBy: { createdAt: "desc" }, take: 40, select: { id: true, message: true, createdAt: true } },
      project: { select: { id: true, execution_project_number: true, werffoto_numbering: { select: { photos: true } } } },
    },
  });
  if (!row) return null;
  const base = toServiceRow(row);
  const [orders, quotes] = await Promise.all([
    ordersForAccount(row.account.id),
    row.project?.id ? quotesForProject(row.project.id) : Promise.resolve([] as FlowQuoteChoice[]),
  ]);
  const priced = pricedFromOrder(row.linked_order?.lines ?? []);
  const minutes = row.interventions.reduce((sum, visit) => sum + visit.duration_minutes, 0) || row.estimate_minutes || 0;
  return {
    ...base,
    description: row.description,
    street: row.street,
    postalCode: row.postal_code,
    country: row.country,
    warranty: row.warranty,
    warrantyLabel: WARRANTY_LABEL[row.warranty],
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email,
    internalNotes: row.internal_notes,
    projectPositions: projectPositionChoices(row.project?.werffoto_numbering?.photos),
    positions: row.positions.map((position) => ({
      id: position.id,
      number: position.position_number,
      location: position.location,
      component: position.component,
      componentLabel: position.component ? COMPONENT_LABEL[position.component] : null,
      note: position.note,
    })),
    emails: row.emails.map((email) => ({
      id: email.id,
      subject: email.subject,
      fromName: email.from_name,
      fromEmail: email.from_email,
      linked: Boolean(email.email_id),
    })),
    files: row.attachments.map((file) => ({
      id: file.id,
      name: file.document.document_name,
      kind: file.kind,
      href: `/api/documents/${file.document.id}/file`,
      positionId: file.position_id,
      interventionId: file.intervention_id,
    })),
    interventions: row.interventions.map((visit) => {
      const day = dayString(visit.plan_day);
      return {
        id: visit.id,
        assignment: visit.assignment,
        durationMinutes: visit.duration_minutes,
        durationLabel: formatDuration(visit.duration_minutes),
        status: visit.status,
        statusLabel: PLAN_LABEL[visit.status],
        city: visit.city,
        street: visit.street,
        postalCode: visit.postal_code,
        country: visit.country,
        day,
        startMinutes: visit.start_minutes,
        technician: personName(visit.technician),
        appointment: plannedAppointment([{ day, startMinutes: visit.start_minutes, status: visit.status }]),
        workDone: visit.work_done,
        report: visit.report,
        parts: visit.parts,
      };
    }),
    history: row.history.map((line) => ({
      id: line.id,
      message: line.message,
      at: line.createdAt.toISOString(),
    })),
    sheet: sheetFrom(row),
    orders,
    quotes,
    costs: {
      minutes,
      parts: row.interventions.flatMap((visit) => visit.parts.map((part) => ({ name: part.name, quantity: part.quantity }))),
      priced: priced.filter((line) => line.amountCent != null && line.amountCent > 0).map((line) => ({
        label: line.label,
        amountCent: line.amountCent ?? 0,
      })),
    },
  };
}

export async function updateServiceDossier(user: AuthzUser, dossierId: string, input: {
  title: string;
  description?: string;
  origin: string;
  status: string;
  priority: string;
  warranty: string;
  assigneeId?: string | null;
  nextAction?: string;
  followUpDate?: string | null;
  reportedAt: string;
  street?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  projectId?: string | null;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  internalNotes?: string;
}) {
  const current = await visibleDossier(user, dossierId);
  const origin = input.origin;
  if (!isServiceOrigin(origin)) throw new ServiceError("invalidOrigin");
  const title = requireText(input.title, "titleRequired", 200);
  const status = parseStatus(input.status);
  const priority = parsePriority(input.priority);
  const warranty = parseWarranty(input.warranty);
  const reportedAt = requireDay(input.reportedAt);
  const followUp = optionalDay(input.followUpDate);
  const assigneeId = await requireUser(input.assigneeId, "notFound");
  const projectId = input.projectId?.trim() || null;
  if (projectId) {
    const project = await visibleProject(user, projectId);
    assertProjectCustomer(project.account, current.account_id);
  }
  await prismadb.$transaction(async (tx) => {
    await tx.crm_ServiceDossiers.update({
      where: { id: dossierId },
      data: {
        title,
        description: optionalText(input.description),
        origin,
        status,
        priority,
        warranty,
        reported_at: asDate(reportedAt),
        follow_up_date: followUp ? asDate(followUp) : null,
        assignee_id: assigneeId,
        next_action: optionalText(input.nextAction, 500),
        street: optionalText(input.street, 200),
        postal_code: optionalText(input.postalCode, 20),
        city: optionalText(input.city, 80),
        country: optionalText(input.country, 80),
        opportunity_id: projectId,
        contact_name: optionalText(input.contactName, 200),
        contact_phone: optionalText(input.contactPhone, 40),
        contact_email: optionalText(input.contactEmail, 200),
        internal_notes: optionalText(input.internalNotes, 8000),
        updatedBy: user.id,
      },
    });
    const bits = [`status ${STATUS_LABEL[status]}`, `garantie ${WARRANTY_LABEL[warranty]}`];
    await history(tx, dossierId, `Dossier bijgewerkt (${bits.join(", ")}).`, user.id);
  });
}

export async function addServicePosition(user: AuthzUser, dossierId: string, input: {
  positionNumber?: string;
  location?: string;
  component?: string;
  note?: string;
}) {
  await visibleDossier(user, dossierId);
  const number = optionalText(input.positionNumber, 40);
  const location = optionalText(input.location, 120);
  if (!number && !location) throw new ServiceError("positionRequired");
  let component: ServiceComponent | null = null;
  if (input.component?.trim()) {
    if (!isServiceComponent(input.component)) throw new ServiceError("invalidComponent");
    component = input.component;
  }
  await prismadb.$transaction(async (tx) => {
    await tx.crm_ServicePositions.create({
      data: {
        dossier_id: dossierId,
        position_number: number,
        location,
        component,
        note: optionalText(input.note, 1000),
        createdBy: user.id,
      },
    });
    const label = [number, location, component ? COMPONENT_LABEL[component] : null].filter(Boolean).join(" · ");
    await history(tx, dossierId, `Positie toegevoegd: ${label}.`, user.id);
  });
}

export async function registerServiceEmail(user: AuthzUser, dossierId: string, input: {
  subject: string;
  fromName?: string;
  fromEmail: string;
  files?: ServiceFileInput[];
}) {
  await visibleDossier(user, dossierId);
  const subject = requireText(input.subject, "subjectRequired", 300);
  const fromEmail = requireText(input.fromEmail, "senderRequired", 200);
  const fromName = optionalText(input.fromName, 200);
  await prismadb.$transaction(async (tx) => {
    const email = await tx.crm_ServiceEmails.create({
      data: {
        dossier_id: dossierId,
        subject,
        from_name: fromName,
        from_email: fromEmail,
        createdBy: user.id,
      },
      select: { id: true },
    });
    for (const file of input.files ?? []) {
      const documentId = await storeDocument(user, file, file.mimeType.startsWith("image/") ? "PHOTO" : "OTHER");
      await tx.crm_ServiceAttachments.create({
        data: {
          dossier_id: dossierId,
          service_email_id: email.id,
          document_id: documentId,
          kind: file.mimeType.startsWith("image/") ? "PHOTO" : "DOCUMENT",
          createdBy: user.id,
        },
      });
    }
    await history(tx, dossierId, `E-mail geregistreerd: ${subject}.`, user.id);
  });
}

async function storeDocument(user: AuthzUser, file: ServiceFileInput, systemType: "PHOTO" | "OTHER") {
  let stored: { key: string; document_file_url: string };
  try {
    const { newDocumentFile } = await import("@/lib/documents/new-document-file");
    stored = await newDocumentFile(file.key);
  } catch {
    throw new ServiceError("fileInvalid");
  }
  const doc = await prismadb.documents.create({
    data: {
      v: 0,
      document_name: file.fileName.trim().slice(0, 180) || "bijlage",
      description: systemType === "PHOTO" ? "Foto dienst na verkoop" : "Document dienst na verkoop",
      ...stored,
      size: file.size,
      document_file_mimeType: file.mimeType,
      document_system_type: systemType,
      processing_status: "PENDING",
      createdBy: user.id,
      assigned_user: user.id,
    },
    select: { id: true },
  });
  return doc.id;
}

export async function addServiceFile(user: AuthzUser, dossierId: string, input: {
  file: ServiceFileInput;
  kind: "PHOTO" | "DOCUMENT";
  positionId?: string | null;
  interventionId?: string | null;
}) {
  await visibleDossier(user, dossierId);
  if (input.positionId) {
    const position = await prismadb.crm_ServicePositions.findFirst({
      where: { id: input.positionId, dossier_id: dossierId },
      select: { id: true },
    });
    if (!position) throw new ServiceError("notFound");
  }
  if (input.interventionId) {
    const visit = await prismadb.crm_ServiceInterventions.findFirst({
      where: { id: input.interventionId, dossier_id: dossierId },
      select: { id: true },
    });
    if (!visit) throw new ServiceError("notFound");
  }
  const documentId = await storeDocument(user, input.file, input.kind === "PHOTO" ? "PHOTO" : "OTHER");
  await prismadb.$transaction(async (tx) => {
    await tx.crm_ServiceAttachments.create({
      data: {
        dossier_id: dossierId,
        position_id: input.positionId || null,
        intervention_id: input.interventionId || null,
        document_id: documentId,
        kind: input.kind,
        createdBy: user.id,
      },
    });
    await history(tx, dossierId, input.kind === "PHOTO" ? "Foto toegevoegd." : "Document toegevoegd.", user.id, input.interventionId || undefined);
  });
}

export async function approveServiceForPlanning(user: AuthzUser, dossierId: string, input: {
  assignment: string;
  durationMinutes: number;
  street: string;
  postalCode?: string;
  city: string;
  country?: string;
}): Promise<{ id: string; created: boolean }> {
  const dossier = await visibleDossier(user, dossierId);
  const assignment = requireText(input.assignment, "assignmentRequired", 500);
  const address = interventionAddress(input);
  const duration = input.durationMinutes;
  if (!Number.isInteger(duration) || duration < 15 || duration > 12 * 60) throw new ServiceError("durationInvalid");
  const key = approvalKey({
    assignment,
    durationMinutes: duration,
    street: address.street,
    postalCode: input.postalCode ?? "",
    city: address.city,
  });
  const existing = await prismadb.crm_ServiceInterventions.findFirst({
    where: { dossier_id: dossierId, approval_key: key },
    select: { id: true },
  });
  const decision = approvalDecision(existing?.id ?? null);
  if (!decision.create && decision.id) return { id: decision.id, created: false };
  try {
    const created = await prismadb.$transaction(async (tx) => {
      const visit = await tx.crm_ServiceInterventions.create({
        data: {
          dossier_id: dossierId,
          assignment,
          duration_minutes: duration,
          street: address.street,
          postal_code: optionalText(input.postalCode, 20),
          city: address.city,
          country: optionalText(input.country, 80),
          status: "WACHTLIJST",
          approval_key: key,
          createdBy: user.id,
        },
        select: { id: true },
      });
      const next = statusAfterApproval(dossier.status);
      if (next !== dossier.status) {
        await tx.crm_ServiceDossiers.update({
          where: { id: dossierId },
          data: { status: next, updatedBy: user.id },
        });
      }
      await history(tx, dossierId, `Goedgekeurd voor planning: ${assignment} (${formatDuration(duration)}).`, user.id, visit.id);
      return visit;
    });
    return { id: created.id, created: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const again = await prismadb.crm_ServiceInterventions.findFirst({
        where: { dossier_id: dossierId, approval_key: key },
        select: { id: true },
      });
      if (again) return { id: again.id, created: false };
    }
    throw error;
  }
}

export async function scheduleServiceIntervention(user: AuthzUser, interventionId: string, input: {
  technicianId: string;
  day: string;
  startMinutes: number;
}): Promise<{ dossierId: string }> {
  denyPartner(user);
  const technicianId = await requireUser(input.technicianId, "technicianRequired");
  if (!technicianId) throw new ServiceError("technicianRequired");
  const day = requireDay(input.day);
  const visit = await prismadb.crm_ServiceInterventions.findFirst({
    where: { id: interventionId, dossier: serviceWhere(user) },
    select: {
      id: true,
      dossier_id: true,
      duration_minutes: true,
      status: true,
      assignment: true,
      dossier: { select: { status: true } },
    },
  });
  if (!visit) throw new ServiceError("notFound");
  if (visit.status === "AFGEROND") throw new ServiceError("notFound");
  const window = scheduleWindow(input.startMinutes, visit.duration_minutes);
  if (!window) throw new ServiceError("durationInvalid");
  await prismadb.$transaction(async (tx) => {
    await tx.crm_ServiceInterventions.update({
      where: { id: visit.id },
      data: {
        status: visit.status === "IN_UITVOERING" ? "IN_UITVOERING" : "GEPLAND",
        technician_id: technicianId,
        plan_day: asDate(day),
        start_minutes: window.start,
        end_minutes: window.end,
      },
    });
    const next = statusAfterSchedule(visit.dossier.status);
    if (next !== visit.dossier.status) {
      await tx.crm_ServiceDossiers.update({
        where: { id: visit.dossier_id },
        data: { status: next, updatedBy: user.id },
      });
    }
    await history(
      tx,
      visit.dossier_id,
      `Ingepland op ${day} om ${String(Math.floor(window.start / 60)).padStart(2, "0")}:${String(window.start % 60).padStart(2, "0")}: ${visit.assignment}.`,
      user.id,
      visit.id,
    );
  });
  return { dossierId: visit.dossier_id };
}

export async function returnServiceToQueue(user: AuthzUser, interventionId: string) {
  denyPartner(user);
  const visit = await prismadb.crm_ServiceInterventions.findFirst({
    where: { id: interventionId, dossier: serviceWhere(user) },
    select: { id: true, dossier_id: true, status: true, assignment: true, dossier: { select: { status: true } } },
  });
  if (!visit) throw new ServiceError("notFound");
  if (visit.status === "WACHTLIJST") return;
  const others = await prismadb.crm_ServiceInterventions.count({
    where: {
      dossier_id: visit.dossier_id,
      id: { not: visit.id },
      status: { in: ["GEPLAND", "IN_UITVOERING"] },
    },
  });
  await prismadb.$transaction(async (tx) => {
    await tx.crm_ServiceInterventions.update({
      where: { id: visit.id },
      data: {
        status: "WACHTLIJST",
        plan_day: null,
        start_minutes: null,
        end_minutes: null,
        technician_id: null,
        queued_at: new Date(),
      },
    });
    const next = statusAfterReturn(visit.dossier.status, others > 0);
    if (next !== visit.dossier.status) {
      await tx.crm_ServiceDossiers.update({
        where: { id: visit.dossier_id },
        data: { status: next, updatedBy: user.id },
      });
    }
    await history(tx, visit.dossier_id, `Terug naar de wachtlijst: ${visit.assignment}.`, user.id, visit.id);
  });
}

export async function registerServiceWork(user: AuthzUser, interventionId: string, input: {
  workDone?: string;
  report?: string;
  parts?: { name: string; quantity?: string }[];
  done?: boolean;
}) {
  denyPartner(user);
  const visit = await prismadb.crm_ServiceInterventions.findFirst({
    where: { id: interventionId, dossier: serviceWhere(user) },
    select: { id: true, dossier_id: true, status: true },
  });
  if (!visit) throw new ServiceError("notFound");
  if (visit.status === "WACHTLIJST") throw new ServiceError("notFound");
  const parts = (input.parts ?? []).map((part) => ({
    name: requireText(part.name, "partRequired", 200),
    quantity: optionalText(part.quantity, 40),
  }));
  const next: ServicePlanStatus = input.done ? "AFGEROND" : "IN_UITVOERING";
  await prismadb.$transaction(async (tx) => {
    await tx.crm_ServiceInterventions.update({
      where: { id: visit.id },
      data: {
        work_done: optionalText(input.workDone, 4000),
        report: optionalText(input.report, 8000),
        status: next,
      },
    });
    if (parts.length) {
      await tx.crm_ServiceParts.createMany({
        data: parts.map((part) => ({ intervention_id: visit.id, name: part.name, quantity: part.quantity })),
      });
    }
    await history(tx, visit.dossier_id, input.done ? "Interventie afgerond." : "Werken geregistreerd.", user.id, visit.id);
    if (input.done) {
      const open = await tx.crm_ServiceInterventions.count({
        where: { dossier_id: visit.dossier_id, status: { not: "AFGEROND" } },
      });
      if (open === 0) {
        await tx.crm_ServiceDossiers.update({
          where: { id: visit.dossier_id },
          data: { status: "AFGEROND", updatedBy: user.id },
        });
      }
    } else {
      await tx.crm_ServiceDossiers.update({
        where: { id: visit.dossier_id },
        data: { status: "IN_UITVOERING", updatedBy: user.id },
      });
    }
  });
}

export async function loadNewDossierContext(user: AuthzUser, query: {
  account?: string;
  project?: string;
  email?: string;
  origin?: string;
}): Promise<{
  origin: ServiceOrigin;
  account: CustomerHit | null;
  project: ProjectHit | null;
  email: { id: string; subject: string; fromName: string | null; fromEmail: string | null; body: string | null } | null;
}> {
  denyPartner(user);
  let project: ProjectHit | null = null;
  if (query.project) {
    try {
      const row = await visibleProject(user, query.project);
      project = {
        id: row.id,
        number: row.execution_project_number!,
        name: row.name,
        customerId: row.account,
        customerName: row.assigned_account?.name ?? null,
        street: row.project_street,
        postalCode: row.project_postal_code,
        city: row.project_city,
        country: row.project_country,
        closed: executionProjectClosed(row.dossier_status),
      };
    } catch (error) {
      if (!(error instanceof ServiceError)) throw error;
    }
  }
  let account: CustomerHit | null = null;
  const accountId = query.account || project?.customerId || "";
  if (accountId) {
    const where = seesEveryDossier(user)
      ? { id: accountId, deletedAt: null }
      : { id: accountId, ...accountReadScopeWhere(user) };
    const row = await prismadb.crm_Accounts.findFirst({ where, select: customerSelect });
    if (row) account = customerHit(row);
  }
  let email: { id: string; subject: string; fromName: string | null; fromEmail: string | null; body: string | null } | null = null;
  if (query.email) {
    const row = await prismadb.email.findFirst({
      where: { id: query.email, userId: user.id, isDeleted: false },
      select: { id: true, subject: true, fromName: true, fromEmail: true, bodyText: true },
    });
    if (row) {
      email = {
        id: row.id,
        subject: row.subject?.trim() || "",
        fromName: row.fromName,
        fromEmail: row.fromEmail,
        body: row.bodyText,
      };
    }
  }
  const origin = email ? "EMAIL" : project ? parseOrigin(query.origin, "SITE") : parseOrigin(query.origin, "PHONE");
  return { origin, account, project, email };
}

export async function listServiceQueue(user: AuthzUser): Promise<ServiceQueueCard[]> {
  const rows = await prismadb.crm_ServiceInterventions.findMany({
    where: { status: "WACHTLIJST", dossier: serviceWhere(user) },
    select: {
      id: true,
      dossier_id: true,
      assignment: true,
      duration_minutes: true,
      city: true,
      queued_at: true,
      postal_code: true,
      dossier: {
        select: {
          priority: true,
          postal_code: true,
          reserve_on: true,
          account: { select: { name: true } },
          project: { select: { execution_project_number: true } },
        },
      },
    },
    orderBy: { queued_at: "asc" },
    take: 100,
  });
  return rows.map((row) => ({
    id: row.id,
    dossierId: row.dossier_id,
    customer: row.dossier.account.name,
    projectNumber: row.dossier.project?.execution_project_number ?? null,
    city: row.city,
    assignment: row.assignment,
    durationMinutes: row.duration_minutes,
    priority: PRIORITY_LABEL[row.dossier.priority],
    waitingSince: row.queued_at.toISOString(),
    region: regionFromPostal(row.postal_code || row.dossier.postal_code),
    reserveOn: dayString(row.dossier.reserve_on),
  }));
}

export async function loadServicePlanningJobs(user: AuthzUser): Promise<PlanningJobDraft[]> {
  denyPartner(user);
  const rows = await prismadb.crm_ServiceInterventions.findMany({
    where: {
      plan_day: { not: null },
      status: { in: ["GEPLAND", "IN_UITVOERING"] },
      dossier: serviceWhere(user),
    },
    select: {
      id: true,
      dossier_id: true,
      assignment: true,
      city: true,
      street: true,
      postal_code: true,
      plan_day: true,
      start_minutes: true,
      end_minutes: true,
      technician: { select: { id: true, name: true, email: true, account_name: true } },
      dossier: {
        select: {
          account: { select: { name: true } },
          project: { select: { id: true, execution_project_number: true } },
        },
      },
    },
  });
  return rows.flatMap((row) => {
    const day = dayString(row.plan_day);
    if (!day) return [];
    const address = [row.street, row.postal_code, row.city].filter(Boolean).join(", ");
    return [{
      id: jobId("service", row.id),
      kind: "service" as const,
      board: "dienst-na-verkoop" as const,
      projectId: row.dossier.project?.id ?? null,
      projectNumber: row.dossier.project?.execution_project_number ?? null,
      customer: row.dossier.account.name,
      address: address || null,
      text: row.assignment,
      workDays: 1,
      place: row.city,
      startMinutes: row.start_minutes,
      endMinutes: row.end_minutes,
      assigneeId: row.technician?.id ?? null,
      assigneeName: personName(row.technician),
      dossierHref: `/dienst-na-verkoop/dossiers/${row.dossier_id}`,
      start: day,
      end: day,
      days: [day],
    }];
  });
}

export async function moveServiceVisit(user: AuthzUser, interventionId: string, day: string | null) {
  if (!day) {
    await returnServiceToQueue(user, interventionId);
    return { start: null as string | null };
  }
  const visit = await prismadb.crm_ServiceInterventions.findFirst({
    where: { id: interventionId, dossier: serviceWhere(user) },
    select: { technician_id: true, start_minutes: true },
  });
  if (!visit?.technician_id || visit.start_minutes == null) throw new ServiceError("technicianRequired");
  await scheduleServiceIntervention(user, interventionId, {
    technicianId: visit.technician_id,
    day,
    startMinutes: visit.start_minutes,
  });
  return { start: requireDay(day) };
}

function euroNumber(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "object" && "toNumber" in value && typeof value.toNumber === "function") {
    const number = value.toNumber();
    return Number.isFinite(number) ? number : null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function btwLabel(rate: unknown): string {
  const number = euroNumber(rate);
  if (number == null) return "—";
  const shown = Number.isInteger(number) ? String(number) : String(number).replace(".", ",");
  return `${shown}%`;
}

function pricedFromOrder(lines: readonly { productName: string; quantity: unknown; unitPrice: unknown; lineTotal: unknown; vatRate: unknown }[]): BillLine[] {
  return lines.map((line) => {
    const quantity = euroNumber(line.quantity);
    return {
      label: line.productName,
      quantity: quantity != null && quantity > 0 ? quantity : 1,
      unit: "st",
      amountCent: lineAmountCent(euroNumber(line.unitPrice), quantity, euroNumber(line.lineTotal)),
      btw: btwLabel(line.vatRate),
    };
  });
}

function sheetFrom(row: {
  flow: ServiceFlow | null;
  origin: FlowSheet["origin"];
  problem: string | null;
  parts_needed: boolean | null;
  parts_detail: string | null;
  parts_to_order: boolean | null;
  order_id: string | null;
  quote_needed: boolean | null;
  quote_route: ServiceQuoteRoute | null;
  quote_id: string | null;
  people_count: number | null;
  crew_ids: string[];
  estimate_minutes: number | null;
  need_stelling: boolean;
  need_kraan: boolean;
  need_hoogwerker: boolean;
  need_spin: boolean;
  need_tvh: boolean;
  deliveries_checked: boolean;
  lift_ordered: boolean;
  crane_planned: boolean;
  region_planned: boolean;
  customer_notified: boolean;
  articles_on_order: boolean | null;
  delivery_on: Date | null;
  reserve_on: Date | null;
  plan_immediately: boolean;
  report_to_stijn: boolean;
  after_result: ServiceAfter;
  factuur: { id: string; nummer: string; status: string } | null;
}): FlowSheet {
  return {
    flow: row.flow,
    origin: row.origin,
    problem: row.problem,
    partsNeeded: row.parts_needed,
    partsDetail: row.parts_detail,
    partsToOrder: row.parts_to_order,
    orderId: row.order_id,
    quoteNeeded: row.quote_needed,
    quoteRoute: row.quote_route,
    quoteId: row.quote_id,
    peopleCount: row.people_count,
    crewIds: row.crew_ids,
    estimateMinutes: row.estimate_minutes,
    stelling: row.need_stelling,
    kraan: row.need_kraan,
    hoogwerker: row.need_hoogwerker,
    spin: row.need_spin,
    tvh: row.need_tvh,
    deliveriesChecked: row.deliveries_checked,
    liftOrdered: row.lift_ordered,
    cranePlanned: row.crane_planned,
    regionPlanned: row.region_planned,
    customerNotified: row.customer_notified,
    articlesOnOrder: row.articles_on_order,
    deliveryOn: dayString(row.delivery_on),
    reserveOn: dayString(row.reserve_on),
    planImmediately: row.plan_immediately,
    reportToStijn: row.report_to_stijn,
    after: row.after_result,
    invoiceId: row.factuur?.status === "Concept" ? row.factuur.id : null,
    invoiceNumber: row.factuur?.status === "Concept" ? row.factuur.nummer : null,
  };
}

async function ordersForAccount(accountId: string): Promise<FlowOrderChoice[]> {
  const rows = await prismadb.crm_Orders.findMany({
    where: { accountId },
    select: { id: true, number: true, requestedDeliveryDate: true },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    delivery: dayString(row.requestedDeliveryDate),
  }));
}

async function quotesForProject(projectId: string): Promise<FlowQuoteChoice[]> {
  const rows = await prismadb.crm_ExternalQuotes.findMany({
    where: { deletedAt: null, family: { dossier_id: projectId } },
    select: { id: true, quote_number: true },
    orderBy: { quote_number: "asc" },
    take: 40,
  });
  return rows.map((row) => ({ id: row.id, number: row.quote_number }));
}

function alsDienstFactuur(value: Prisma.JsonValue, id: string): VoorbeeldFactuur | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as VoorbeeldFactuur;
  if (row.herkomst !== "dienst" || row.status !== "Concept" || !Array.isArray(row.regels)) return null;
  if (typeof row.vastBedragCent !== "number" || row.vastBedragCent <= 0 || typeof row.nummer !== "string") return null;
  return { ...row, id };
}

export async function listServiceConcepten(user: AuthzUser): Promise<VoorbeeldFactuur[]> {
  denyPartner(user);
  const rows = await prismadb.crm_ServiceFacturen.findMany({
    where: { status: "Concept", dossier: serviceWhere(user) },
    select: { id: true, payload: true },
    orderBy: { updatedAt: "desc" },
  });
  return rows.flatMap((row) => {
    const factuur = alsDienstFactuur(row.payload, row.id);
    return factuur ? [factuur] : [];
  });
}

async function writeServiceConcept(user: AuthzUser, dossierId: string): Promise<VoorbeeldFactuur | null> {
  const row = await prismadb.crm_ServiceDossiers.findFirst({
    where: { id: dossierId, ...serviceWhere(user) },
    select: {
      id: true,
      number: true,
      title: true,
      estimate_minutes: true,
      account: { select: { name: true } },
      project: { select: { execution_project_number: true } },
      factuur: { select: { id: true } },
      interventions: { select: { duration_minutes: true, parts: { select: { name: true } } } },
      linked_order: {
        select: {
          lines: { select: { productName: true, quantity: true, unitPrice: true, lineTotal: true, vatRate: true } },
        },
      },
    },
  });
  if (!row) throw new ServiceError("notFound");
  const minutes = row.interventions.reduce((sum, visit) => sum + visit.duration_minutes, 0) || row.estimate_minutes || 0;
  const lines: BillLine[] = [
    ...pricedFromOrder(row.linked_order?.lines ?? []),
    ...(minutes > 0 ? [{ label: `Uren (${minutes} min)`, quantity: minutes / 60, unit: "u", amountCent: null, btw: "—" }] : []),
    ...row.interventions.flatMap((visit) => visit.parts.map((part) => ({
      label: part.name,
      quantity: 1,
      unit: "st",
      amountCent: null,
      btw: "—",
    }))),
  ];
  const factuur = conceptFromAmounts({
    id: row.factuur?.id ?? randomUUID(),
    number: row.number,
    customer: row.account.name,
    datum: brusselsToday(),
    reference: row.project?.execution_project_number ?? row.number,
    lines,
  });
  if (!factuur) return null;
  await prismadb.crm_ServiceFacturen.upsert({
    where: { dossier_id: dossierId },
    create: {
      id: factuur.id,
      dossier_id: dossierId,
      nummer: factuur.nummer,
      status: "Concept",
      payload: factuur as unknown as Prisma.InputJsonValue,
    },
    update: {
      nummer: factuur.nummer,
      status: "Concept",
      payload: factuur as unknown as Prisma.InputJsonValue,
    },
  });
  await prismadb.$transaction(async (tx) => {
    await history(tx, dossierId, `Conceptfactuur ${factuur.nummer} klaar ter controle.`, user.id);
  });
  return factuur;
}

async function placeFinishHold(user: AuthzUser, dossierId: string, parsed: ReturnType<typeof parseFlow>) {
  const assignment = finishHoldAssignment(parsed);
  if (!assignment || !parsed.estimateMinutes) return;
  const dossier = await prismadb.crm_ServiceDossiers.findFirst({
    where: { id: dossierId, ...serviceWhere(user) },
    select: { street: true, postal_code: true, city: true, country: true },
  });
  if (!dossier?.street?.trim() || !dossier.city?.trim()) return;
  const existing = await prismadb.crm_ServiceInterventions.findFirst({
    where: {
      dossier_id: dossierId,
      status: "WACHTLIJST",
      OR: [
        { assignment: { startsWith: "Afwerking onder voorbehoud" } },
        { assignment: { startsWith: "Afwerking meteen" } },
      ],
    },
    select: { id: true },
  });
  if (existing) {
    await prismadb.crm_ServiceInterventions.update({
      where: { id: existing.id },
      data: { assignment, duration_minutes: parsed.estimateMinutes },
    });
    return;
  }
  await approveServiceForPlanning(user, dossierId, {
    assignment,
    durationMinutes: parsed.estimateMinutes,
    street: dossier.street,
    postalCode: dossier.postal_code ?? undefined,
    city: dossier.city,
    country: dossier.country ?? undefined,
  });
}

export async function saveServiceFlow(
  user: AuthzUser,
  dossierId: string,
  input: FlowInput,
): Promise<{ invoiceNumber: string | null; noAmount: boolean }> {
  const current = await visibleDossier(user, dossierId);
  const parsed = parseFlow(input);
  if (parsed.projectId) {
    const project = await visibleProject(user, parsed.projectId);
    assertProjectCustomer(project.account, current.account_id);
  }
  const projectId = parsed.projectId ?? current.opportunity_id;
  if (parsed.orderId) {
    const order = await prismadb.crm_Orders.findFirst({
      where: { id: parsed.orderId, accountId: current.account_id },
      select: { id: true, requestedDeliveryDate: true },
    });
    if (!order) throw new ServiceError("orderMismatch");
    if (parsed.articlesOnOrder === true && !parsed.deliveryOn && order.requestedDeliveryDate) {
      parsed.deliveryOn = dayString(order.requestedDeliveryDate);
      parsed.reserveOn = parsed.deliveryOn ? reserveDay(parsed.deliveryOn) : null;
    }
  }
  if (parsed.quoteId) {
    if (!projectId) throw new ServiceError("notFound");
    const quote = await prismadb.crm_ExternalQuotes.findFirst({
      where: { id: parsed.quoteId, deletedAt: null, family: { dossier_id: projectId } },
      select: { id: true },
    });
    if (!quote) throw new ServiceError("notFound");
  }
  for (const crewId of parsed.crewIds) await requireUser(crewId, "notFound");

  await prismadb.$transaction(async (tx) => {
    await tx.crm_ServiceDossiers.update({
      where: { id: dossierId },
      data: {
        flow: parsed.flow,
        origin: parsed.origin,
        problem: parsed.problem,
        opportunity_id: parsed.projectId ?? undefined,
        parts_needed: parsed.partsNeeded,
        parts_detail: parsed.partsDetail,
        parts_to_order: parsed.partsToOrder,
        order_id: parsed.orderId,
        quote_needed: parsed.quoteNeeded,
        quote_route: parsed.quoteRoute,
        quote_id: parsed.quoteId,
        people_count: parsed.peopleCount,
        crew_ids: parsed.crewIds,
        estimate_minutes: parsed.estimateMinutes,
        need_stelling: parsed.stelling,
        need_kraan: parsed.kraan,
        need_hoogwerker: parsed.hoogwerker,
        need_spin: parsed.spin,
        need_tvh: parsed.tvh,
        deliveries_checked: parsed.deliveriesChecked,
        lift_ordered: parsed.liftOrdered,
        crane_planned: parsed.cranePlanned,
        region_planned: parsed.regionPlanned,
        customer_notified: parsed.customerNotified,
        articles_on_order: parsed.articlesOnOrder,
        delivery_on: parsed.deliveryOn ? asDate(parsed.deliveryOn) : null,
        reserve_on: parsed.reserveOn ? asDate(parsed.reserveOn) : null,
        plan_immediately: parsed.planImmediately,
        report_to_stijn: parsed.reportToStijn,
        after_result: parsed.after,
        next_action: parsed.after === "TERUG_PROJECTLEIDER" ? "Terug naar de projectleider" : undefined,
        updatedBy: user.id,
      },
    });
    const note = parsed.after === "OPEN" ? "Flow bewaard." : `Flow bewaard (${parsed.after}).`;
    await history(tx, dossierId, note, user.id);
  });

  let invoiceNumber: string | null = null;
  let noAmount = false;
  if (parsed.after === "OPGELOST" || parsed.after === "ALLES_IN_ORDE") {
    const factuur = await writeServiceConcept(user, dossierId);
    if (factuur) invoiceNumber = factuur.nummer;
    else {
      noAmount = true;
      await prismadb.$transaction(async (tx) => {
        await history(tx, dossierId, "Geen conceptfactuur: er staan geen bedragen op de uren of de onderdelen.", user.id);
      });
    }
  }
  const next = statusForOutcome(parsed.after, Boolean(invoiceNumber));
  if (next) {
    await prismadb.crm_ServiceDossiers.update({
      where: { id: dossierId },
      data: { status: next, updatedBy: user.id },
    });
    await prismadb.$transaction(async (tx) => {
      const label = next === "AFGEROND"
        ? "afgerond, concept naar facturatie"
        : parsed.after === "TERUG_PROJECTLEIDER"
          ? "terug naar de projectleider"
          : "terug naar analyse";
      await history(tx, dossierId, `Status ${label}.`, user.id);
    });
  }
  if (parsed.flow === "AFWERKING" && parsed.after === "OPEN") await placeFinishHold(user, dossierId, parsed);
  return { invoiceNumber, noAmount };
}
