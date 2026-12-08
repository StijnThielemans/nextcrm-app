import type { AuthzUser } from "@/lib/authz";
import { opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { prismadb } from "@/lib/prisma";
import {
  bestellingSentDate,
  orderFollowGroups,
  orderMetaFromTags,
  type OrderFollowFile,
} from "@/lib/projectleiding/order-follow";
import { dossierIsReadOnly } from "@/lib/sales/dossier-lock";
import { SalesError } from "@/lib/sales/errors";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";

export type WarehouseProjectOrders = {
  id: string;
  projectNumber: string;
  name: string | null;
  customerName: string | null;
  locked: boolean;
  documents: OrderFollowFile[];
};

export type WarehouseOrderCounts = {
  bestellingen: number;
  orderbevestigingen: number;
  leverbonnen: number;
  zonderOrderbevestiging: number;
  zonderLeverbon: number;
};

type StoredDocument = {
  id: string;
  document_name: string;
  filing_category: string | null;
  document_system_type: string | null;
  status: string | null;
  tags: unknown;
  createdAt: Date | null;
};

/** Same document fields the project screen hands to the Bestellingen block. */
export function warehouseOrderFile(document: StoredDocument): OrderFollowFile {
  const meta = orderMetaFromTags(document.tags);
  const category = document.filing_category ?? document.document_system_type;
  return {
    id: document.id,
    name: document.document_name,
    category,
    followStatus: document.status,
    deliveryDate: meta.deliveryDate,
    supplier: meta.supplier,
    orderLink: meta.orderLink,
    pdfDate: meta.pdfDate,
    pdfPrice: meta.pdfPrice,
    sentDate: category === "BESTELLINGEN" ? bestellingSentDate(meta.sentDate, document.createdAt) : null,
  };
}

/**
 * Counts from the files already on each project.
 * A bestelling without a linked orderbevestiging is open.
 * A bestelling or orderbevestiging without a linked leverbon is open.
 * Prices are not counted.
 */
export function warehouseOrderCounts(projects: readonly { documents: readonly OrderFollowFile[] }[]): WarehouseOrderCounts {
  const counts: WarehouseOrderCounts = {
    bestellingen: 0,
    orderbevestigingen: 0,
    leverbonnen: 0,
    zonderOrderbevestiging: 0,
    zonderLeverbon: 0,
  };
  for (const project of projects) {
    for (const group of orderFollowGroups(project.documents)) {
      const confirmations = group.confirmations.filter((slot) => slot.row);
      const notes = group.confirmations.flatMap((slot) => slot.notes);
      if (group.order) counts.bestellingen += 1;
      counts.orderbevestigingen += confirmations.length;
      counts.leverbonnen += notes.length;
      if (group.order && confirmations.length === 0) {
        counts.zonderOrderbevestiging += 1;
        counts.zonderLeverbon += 1;
      } else {
        counts.zonderLeverbon += confirmations.filter((slot) => slot.notes.length === 0).length;
      }
    }
  }
  return counts;
}

function projectReadWhere(user: AuthzUser) {
  if (projectLeaderNameForUser(user)) return { deletedAt: null };
  return opportunityReadScopeWhere(user);
}

/** Projects the viewer may open, with the documents the Bestellingen block already reads. */
export async function loadWarehouseProjects(user: AuthzUser): Promise<WarehouseProjectOrders[]> {
  if (user.role === "partner") throw new SalesError("forbidden");
  const rows = await prismadb.crm_Opportunities.findMany({
    where: {
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      name: true,
      execution_project_number: true,
      dossier_status: true,
      assigned_account: { select: { name: true } },
      documents: {
        where: { document: { deletedAt: null } },
        select: {
          document: {
            select: {
              id: true,
              document_name: true,
              filing_category: true,
              document_system_type: true,
              status: true,
              tags: true,
              createdAt: true,
            },
          },
        },
      },
    },
    orderBy: { execution_project_number: "asc" },
  });
  return rows.flatMap((row) => {
    if (!row.execution_project_number) return [];
    return [{
      id: row.id,
      projectNumber: row.execution_project_number,
      name: row.name,
      customerName: row.assigned_account?.name ?? null,
      locked: dossierIsReadOnly(row.dossier_status),
      documents: row.documents.map((link) => warehouseOrderFile(link.document)),
    }];
  });
}
