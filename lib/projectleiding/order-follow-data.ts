import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { prismadb } from "@/lib/prisma";
import { dossierIsReadOnly } from "@/lib/sales/dossier-lock";
import { SalesError } from "@/lib/sales/errors";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import { canSetOrderFollowStatus, isOrderFollowCategory, orderFollowStatus } from "./order-follow";

function denyPartner(user: AuthzUser) {
  if (user.role === "partner") throw new SalesError("forbidden");
}

function projectReadWhere(user: AuthzUser) {
  if (projectLeaderNameForUser(user)) return { deletedAt: null };
  return opportunityReadScopeWhere(user);
}

async function guardProjectWrite(user: AuthzUser, projectId: string) {
  if (projectLeaderNameForUser(user)) return;
  try {
    await assertCanWriteOpportunity(user, projectId);
  } catch (error) {
    if (error instanceof AuthorizationError) throw new SalesError("forbidden");
    throw error;
  }
}

/** Moves a bestelling or orderbevestiging along the order flow. The file itself stays. */
export async function setOrderFollowStatus(user: AuthzUser, projectId: string, documentId: string, status: string) {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  const project = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: { id: true, dossier_status: true },
  });
  if (!project) throw new SalesError("notFound");
  if (dossierIsReadOnly(project.dossier_status)) throw new SalesError("terminal");

  const id = documentId.trim();
  if (!id) throw new SalesError("notFound");
  const document = await prismadb.documents.findFirst({
    where: {
      id,
      deletedAt: null,
      opportunities: { some: { opportunity_id: projectId } },
    },
    select: { id: true, document_name: true, filing_category: true, status: true },
  });
  if (!document || !isOrderFollowCategory(document.filing_category)) throw new SalesError("notFound");

  const current = orderFollowStatus(document.status);
  if (current === status) return;
  if (!canSetOrderFollowStatus(current, status)) throw new SalesError("invalid");

  const saved = await prismadb.documents.updateMany({
    where: { id: document.id, status: document.status },
    data: { status },
  });
  if (saved.count === 0) throw new SalesError("changed");

  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [{ field: `orderFollowStatus:${document.document_name}`, old: current, new: status }],
    userId: user.id,
  });
}
