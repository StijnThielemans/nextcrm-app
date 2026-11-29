import { prismadb } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz/session";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { SalesError } from "./errors";
import {
  followUpTags,
  isFollowUpTask,
  parseFollowUpQuoteId,
  parseFollowUpStatus,
  parseFollowUpTitle,
  quoteIdFromTags,
  FOLLOW_UP_TASK_KIND,
  type FollowUpTaskStatus,
} from "./follow-up-task";
import { projectLeaderNameForUser } from "./projectbox";

export type FollowUpTaskRow = {
  id: string;
  title: string;
  status: FollowUpTaskStatus;
  assigneeId: string;
  assigneeName: string;
  quoteId: string | null;
  quoteLabel: string | null;
  dossierId: string;
  dossierNumber: string | null;
  projectNumber: string | null;
  /** Null when this login may not open the dossier or the project. */
  href: string | null;
};

export type FollowUpAssignee = { id: string; name: string };

type DossierRow = {
  id: string;
  account: string | null;
  dossier_status: string | null;
  dossier_number: string | null;
  execution_project_number: string | null;
};

function denyPartner(user: AuthzUser) {
  if (user.role === "partner") throw new SalesError("forbidden");
}

async function guardWrite(user: AuthzUser, dossierId: string) {
  try {
    await assertCanWriteOpportunity(user, dossierId);
  } catch (error) {
    if (error instanceof AuthorizationError) throw new SalesError("forbidden");
    throw error;
  }
}

/** A seller stays on their own dossiers. A project leader also reaches a row that already has a project number. */
async function loadReadableDossier(user: AuthzUser, dossierId: string): Promise<DossierRow | null> {
  denyPartner(user);
  const leader = projectLeaderNameForUser(user);
  return prismadb.crm_Opportunities.findFirst({
    where: {
      AND: [
        { id: dossierId, is_dossier: true, deletedAt: null },
        {
          OR: [
            opportunityReadScopeWhere(user),
            ...(leader ? [{ execution_project_number: { not: null } }] : []),
          ],
        },
      ],
    },
    select: {
      id: true,
      account: true,
      dossier_status: true,
      dossier_number: true,
      execution_project_number: true,
    },
  });
}

async function assertCanWriteFollowUp(user: AuthzUser, dossier: DossierRow) {
  if (dossier.dossier_status === "VERLOREN") throw new SalesError("terminal");
  if (projectLeaderNameForUser(user) && dossier.execution_project_number) return;
  await guardWrite(user, dossier.id);
}

async function quoteLabels(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await prismadb.crm_ExternalQuotes.findMany({
    where: { id: { in: ids }, deletedAt: null },
    select: { id: true, quote_number: true },
  });
  return new Map(rows.map((row) => [row.id, row.quote_number]));
}

function hrefFor(dossierId: string, dossierOk: boolean, projectOk: boolean): string | null {
  if (dossierOk) return `/crm/dossiers/${dossierId}`;
  if (projectOk) return `/projectleiding/projecten/${dossierId}`;
  return null;
}

export async function listFollowUpAssignees(user: AuthzUser): Promise<FollowUpAssignee[]> {
  denyPartner(user);
  const rows = await prismadb.users.findMany({
    where: { userStatus: "ACTIVE", role: { not: "partner" } },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name?.trim() || row.email,
  }));
}

export async function listFollowUpTasks(user: AuthzUser, dossierId: string): Promise<FollowUpTaskRow[]> {
  const dossier = await loadReadableDossier(user, dossierId);
  if (!dossier) return [];
  const rows = await prismadb.crm_Accounts_Tasks.findMany({
    where: {
      opportunity_id: dossier.id,
      tags: { path: ["kind"], equals: FOLLOW_UP_TASK_KIND },
    },
    select: {
      id: true,
      title: true,
      taskStatus: true,
      user: true,
      tags: true,
      assigned_user: { select: { name: true, email: true } },
    },
    orderBy: [{ createdAt: "desc" }],
  });
  const labels = await quoteLabels(rows.map((row) => quoteIdFromTags(row.tags)).filter((id): id is string => id != null));
  const href = hrefFor(dossier.id, true, Boolean(dossier.execution_project_number));
  return rows.flatMap((row) => {
    if (!isFollowUpTask(row.tags) || !row.user || !row.taskStatus) return [];
    const quoteId = quoteIdFromTags(row.tags);
    return [{
      id: row.id,
      title: row.title,
      status: row.taskStatus,
      assigneeId: row.user,
      assigneeName: row.assigned_user?.name?.trim() || row.assigned_user?.email || row.user,
      quoteId,
      quoteLabel: quoteId ? labels.get(quoteId) ?? null : null,
      dossierId: dossier.id,
      dossierNumber: dossier.dossier_number,
      projectNumber: dossier.execution_project_number,
      href,
    }];
  });
}

export async function listMyFollowUpTasks(user: AuthzUser): Promise<FollowUpTaskRow[]> {
  denyPartner(user);
  const rows = await prismadb.crm_Accounts_Tasks.findMany({
    where: {
      user: user.id,
      tags: { path: ["kind"], equals: FOLLOW_UP_TASK_KIND },
      opportunity: { is: { is_dossier: true, deletedAt: null } },
    },
    select: {
      id: true,
      title: true,
      taskStatus: true,
      user: true,
      tags: true,
      opportunity_id: true,
      assigned_user: { select: { name: true, email: true } },
      opportunity: {
        select: { id: true, dossier_number: true, execution_project_number: true },
      },
    },
    orderBy: [{ createdAt: "desc" }],
    take: 50,
  });
  const ids = rows.flatMap((row) => (row.opportunity?.id ? [row.opportunity.id] : []));
  const [dossiers, projects] = await Promise.all([
    ids.length === 0
      ? Promise.resolve([])
      : prismadb.crm_Opportunities.findMany({
          where: { id: { in: ids }, is_dossier: true, ...opportunityReadScopeWhere(user) },
          select: { id: true },
        }),
    ids.length === 0 || !projectLeaderNameForUser(user)
      ? Promise.resolve([])
      : prismadb.crm_Opportunities.findMany({
          where: { id: { in: ids }, is_dossier: true, deletedAt: null, execution_project_number: { not: null } },
          select: { id: true },
        }),
  ]);
  const dossierOk = new Set(dossiers.map((row) => row.id));
  const projectOk = new Set(projects.map((row) => row.id));
  const labels = await quoteLabels(rows.map((row) => quoteIdFromTags(row.tags)).filter((id): id is string => id != null));
  return rows.flatMap((row) => {
    if (!isFollowUpTask(row.tags) || !row.user || !row.taskStatus || !row.opportunity) return [];
    const quoteId = quoteIdFromTags(row.tags);
    return [{
      id: row.id,
      title: row.title,
      status: row.taskStatus,
      assigneeId: row.user,
      assigneeName: row.assigned_user?.name?.trim() || row.assigned_user?.email || row.user,
      quoteId,
      quoteLabel: quoteId ? labels.get(quoteId) ?? null : null,
      dossierId: row.opportunity.id,
      dossierNumber: row.opportunity.dossier_number,
      projectNumber: row.opportunity.execution_project_number,
      href: hrefFor(row.opportunity.id, dossierOk.has(row.opportunity.id), projectOk.has(row.opportunity.id)),
    }];
  });
}

export async function createFollowUpTask(
  user: AuthzUser,
  input: { dossierId: string; title: string; assigneeId: string; status?: string; quoteId?: string | null },
): Promise<{ id: string }> {
  const dossier = await loadReadableDossier(user, input.dossierId);
  if (!dossier) throw new SalesError("notFound");
  await assertCanWriteFollowUp(user, dossier);
  const title = parseFollowUpTitle(input.title);
  const status = input.status ? parseFollowUpStatus(input.status) : "ACTIVE";
  const quoteId = parseFollowUpQuoteId(input.quoteId);
  const assigneeId = input.assigneeId?.trim() || "";
  if (!assigneeId) throw new SalesError("assigneeRequired");
  const assignee = await prismadb.users.findFirst({
    where: { id: assigneeId, userStatus: "ACTIVE", role: { not: "partner" } },
    select: { id: true },
  });
  if (!assignee) throw new SalesError("assigneeRequired");
  if (quoteId) {
    const quote = await prismadb.crm_ExternalQuotes.findFirst({
      where: { id: quoteId, deletedAt: null, family: { dossier_id: dossier.id } },
      select: { id: true },
    });
    if (!quote) throw new SalesError("quoteRequired");
  }
  const task = await prismadb.crm_Accounts_Tasks.create({
    data: {
      v: 0,
      title,
      priority: "normal",
      taskStatus: status,
      dueDateAt: null,
      account: dossier.account,
      opportunity_id: dossier.id,
      user: assignee.id,
      createdBy: user.id,
      updatedBy: user.id,
      tags: followUpTags(quoteId),
    },
    select: { id: true },
  });
  await writeAuditLog({
    entityType: "opportunity",
    entityId: dossier.id,
    action: "relation_added",
    changes: [
      { field: "follow_up_task", old: null, new: task.id },
      { field: "title", old: null, new: title },
      { field: "assignee", old: null, new: assignee.id },
      ...(quoteId ? [{ field: "quote_id", old: null, new: quoteId }] : []),
    ],
    userId: user.id,
  });
  return task;
}

export async function updateFollowUpTaskStatus(user: AuthzUser, taskId: string, statusRaw: string): Promise<void> {
  denyPartner(user);
  const status = parseFollowUpStatus(statusRaw);
  const id = taskId.trim();
  if (!id) throw new SalesError("notFound");
  const task = await prismadb.crm_Accounts_Tasks.findFirst({
    where: { id },
    select: {
      id: true,
      taskStatus: true,
      user: true,
      createdBy: true,
      tags: true,
      opportunity_id: true,
    },
  });
  if (!task || !isFollowUpTask(task.tags) || !task.opportunity_id) throw new SalesError("notFound");
  const dossier = await prismadb.crm_Opportunities.findFirst({
    where: { id: task.opportunity_id, is_dossier: true, deletedAt: null },
    select: {
      id: true,
      account: true,
      dossier_status: true,
      dossier_number: true,
      execution_project_number: true,
    },
  });
  if (!dossier) throw new SalesError("notFound");
  if (dossier.dossier_status === "VERLOREN") throw new SalesError("terminal");
  const ownsTask = task.user === user.id || task.createdBy === user.id;
  if (!ownsTask) {
    const readable = await loadReadableDossier(user, dossier.id);
    if (!readable) throw new SalesError("forbidden");
    await assertCanWriteFollowUp(user, readable);
  }
  if (task.taskStatus === status) return;
  await prismadb.crm_Accounts_Tasks.update({
    where: { id: task.id },
    data: { taskStatus: status, updatedBy: user.id },
  });
  await writeAuditLog({
    entityType: "opportunity",
    entityId: dossier.id,
    action: "updated",
    changes: [{ field: "follow_up_task_status", old: task.taskStatus, new: status }],
    userId: user.id,
  });
}
