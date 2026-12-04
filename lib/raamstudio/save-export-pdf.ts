import { DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz";
import { assertCanWriteOpportunity } from "@/lib/authz/scopes/crm";
import { isDocumentKey } from "@/lib/documents/file-key";
import { newDocumentFile } from "@/lib/documents/new-document-file";
import { inngest } from "@/inngest/client";
import { MINIO_BUCKET, minioClient } from "@/lib/minio";
import { prismadb } from "@/lib/prisma";
import { SalesError } from "@/lib/sales/errors";
import { systemTypeForFiling, type DossierDocumentCategory } from "@/lib/sales/labels";
import { raamstudioPlansForDossier } from "./dossier-plans";
import { RAAMSTUDIO_EXPORT_CATEGORY, RAAMSTUDIO_EXPORT_DESCRIPTION, raamstudioExportName } from "./workspace-model";

const PDF_MIME = "application/pdf";
const MAX_BYTES = 25 * 1024 * 1024;

/** Store the previewed PDF on the open dossier. The project file, seller and amounts stay. */
export async function saveRaamstudioExportPdf(
  user: AuthzUser,
  dossierId: string,
  file: { key: string; size: number; mimeType: string },
): Promise<{ id: string; fileName: string }> {
  await assertCanWriteOpportunity(user, dossierId);
  const dossier = await raamstudioPlansForDossier(user, dossierId);
  if (!dossier) throw new SalesError("notFound");
  if (dossier.locked) throw new SalesError("terminal");
  if (!MINIO_BUCKET) throw new Error("MINIO_BUCKET is not defined");
  if (file.mimeType !== PDF_MIME || !Number.isInteger(file.size) || file.size < 8 || file.size > MAX_BYTES) {
    throw new Error("invalid pdf");
  }
  if (!isDocumentKey(file.key) || !file.key.toLowerCase().endsWith(".pdf")) throw new Error("invalid pdf");
  if (!(await storedStartsWithPdf(file.key))) throw new Error("invalid pdf");

  const fileName = raamstudioExportName(dossier.number);
  const stored = await newDocumentFile(file.key);
  const existing = await prismadb.documents.findFirst({
    where: {
      deletedAt: null,
      description: RAAMSTUDIO_EXPORT_DESCRIPTION,
      opportunities: { some: { opportunity_id: dossierId } },
    },
    select: { id: true, key: true },
  });
  const fields = {
    document_name: fileName,
    description: RAAMSTUDIO_EXPORT_DESCRIPTION,
    ...stored,
    size: file.size,
    document_file_mimeType: PDF_MIME,
    document_system_type: systemTypeForFiling(RAAMSTUDIO_EXPORT_CATEGORY),
    filing_category: RAAMSTUDIO_EXPORT_CATEGORY,
  };

  const id = existing
    ? await replaceExport(user, dossierId, existing.id, fields)
    : await createExport(user, dossierId, fields);

  if (existing?.key && existing.key !== file.key) {
    await minioClient.send(new DeleteObjectCommand({ Bucket: MINIO_BUCKET, Key: existing.key })).catch(() => undefined);
  }
  try {
    await inngest.send({ name: "document/uploaded", data: { documentId: id } });
  } catch (error) {
    console.error("[raamstudio] export enrich event failed", error);
  }
  return { id, fileName };
}

async function storedStartsWithPdf(key: string): Promise<boolean> {
  try {
    if (await objectStartsWithPdf(key, true)) return true;
  } catch (error) {
    console.error("[raamstudio] export pdf header", error);
  }
  try {
    return await objectStartsWithPdf(key, false);
  } catch (error) {
    console.error("[raamstudio] export pdf header", error);
    return false;
  }
}

async function objectStartsWithPdf(key: string, ranged: boolean): Promise<boolean> {
  const response = await minioClient.send(new GetObjectCommand({
    Bucket: MINIO_BUCKET,
    Key: key,
    ...(ranged ? { Range: "bytes=0-7" } : {}),
  }));
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
    size += chunk.byteLength;
    if (size >= 5) break;
  }
  return Buffer.concat(chunks).subarray(0, 5).toString("utf8") === "%PDF-";
}

async function createExport(
  user: AuthzUser,
  dossierId: string,
  fields: {
    document_name: string;
    description: string;
    key: string;
    document_file_url: string;
    size: number;
    document_file_mimeType: string;
    document_system_type: ReturnType<typeof systemTypeForFiling>;
    filing_category: DossierDocumentCategory;
  },
) {
  const doc = await prismadb.documents.create({
    data: {
      v: 0,
      ...fields,
      processing_status: "PENDING",
      createdBy: user.id,
      assigned_user: user.id,
      opportunities: { create: { opportunity_id: dossierId } },
    },
    select: { id: true },
  });
  await writeAuditLog({
    entityType: "opportunity",
    entityId: dossierId,
    action: "relation_added",
    changes: [{ field: "document", old: null, new: doc.id }],
    userId: user.id,
  });
  return doc.id;
}

async function replaceExport(
  user: AuthzUser,
  dossierId: string,
  documentId: string,
  fields: {
    document_name: string;
    description: string;
    key: string;
    document_file_url: string;
    size: number;
    document_file_mimeType: string;
    document_system_type: ReturnType<typeof systemTypeForFiling>;
    filing_category: DossierDocumentCategory;
  },
) {
  await prismadb.documents.update({ where: { id: documentId }, data: fields });
  await writeAuditLog({
    entityType: "opportunity",
    entityId: dossierId,
    action: "updated",
    changes: [{ field: "raamstudio_export", old: documentId, new: documentId }],
    userId: user.id,
  });
  return documentId;
}
