import type { AuthzUser } from "@/lib/authz/session";
import { AuthorizationError } from "@/lib/authz/errors";
import { isManagerOrAdmin } from "@/lib/authz/roles";
import { assertCanReadOpportunity } from "@/lib/authz/scopes/crm";
import { prismadb } from "@/lib/prisma";
import { sellerNameForUser } from "./aanvraag-fields";
import { SalesError } from "./errors";

/** The shared inbox from the handleiding: sellers, and people who run that box. */
export function canSeeSharedOffertebox(user: AuthzUser): boolean {
  if (user.role === "partner") return false;
  if (isManagerOrAdmin(user)) return true;
  return sellerNameForUser(user) != null;
}

/** A mail on a dossier follows that dossier's read right. An unlinked mail stays in the shared box. */
export function offerteboxRowVisible(
  user: AuthzUser,
  row: { dossierId: string | null },
  readableDossierIds: ReadonlySet<string>,
): boolean {
  if (row.dossierId) return readableDossierIds.has(row.dossierId);
  return canSeeSharedOffertebox(user);
}

export async function assertCanReadOfferteboxAttachment(user: AuthzUser, attachmentId: string): Promise<void> {
  const attachment = await prismadb.crm_OfferteboxAttachments.findUnique({
    where: { id: attachmentId },
    select: {
      item: {
        select: {
          dossier: { select: { id: true, deletedAt: true } },
        },
      },
    },
  });
  if (!attachment?.item) throw new SalesError("notFound");
  const dossier = attachment.item.dossier;
  const liveId = dossier && !dossier.deletedAt ? dossier.id : null;
  if (!liveId) {
    if (!canSeeSharedOffertebox(user)) throw new SalesError("forbidden");
    return;
  }
  try {
    await assertCanReadOpportunity(user, liveId);
  } catch (error) {
    if (error instanceof AuthorizationError) throw new SalesError("forbidden");
    throw error;
  }
}
