import { randomUUID } from "crypto";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

import { Prisma } from "@prisma/client";

import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { documentFileRoute } from "@/lib/documents/file-key";
import { newDocumentFile } from "@/lib/documents/new-document-file";
import { readDocumentBytesById } from "@/lib/documents/read-bytes";
import { MINIO_BUCKET, minioClient } from "@/lib/minio";
import { prismadb } from "@/lib/prisma";
import { RAAMSTUDIO_DOCUMENT_DESCRIPTION } from "@/lib/raamstudio/workspace-model";
import { plansOnDossier } from "@/lib/raamstudio/dossier-plans";
import { ProjectJsonError, replaceProjectJson } from "@/lib/raamstudio/project-archive";
import { RaamstudioFileError, raamstudioWorkStarted, readRaamstudioPayload } from "@/lib/raamstudio/read-project";
import { planPageBox } from "@/lib/raamstudio/render-plan-page";
import { SalesError } from "@/lib/sales/errors";
import { systemTypeForFiling } from "@/lib/sales/labels";
import { inngest } from "@/inngest/client";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import { materialRowsFromPayload, materialRowsFromStored, mergeMaterialRows, withMaterialRows, type MaterialRow } from "./material-list";
import { checklistForWindows, postInstallRows, withPostInstallChecklist, type PostInstallRow } from "./post-install-checklist";
import {
  planPagesToMeasure,
  raamficheLayout,
  raamfichesFromPayload,
  withProjectleaderNote,
  type PageBox,
  type RaamficheBoard,
} from "./raamfiches";
import { werffichePdfName } from "./werffiche-pdf";
import { isWerffotoFileName, parseStoredPhotos, werffotoDisplayQuery, werffotoVisibleInScope } from "./werffoto-numbering";

const RAAMSTUDIO_MIME = "application/zip";
const PDF_BYTE_LIMIT = 24_000_000;
export const WERFFICHE_PDF_DESCRIPTION = "Werffiche";
const WERFFICHE_PDF_CATEGORY = "WERFVERSLAG" as const;

const EMPTY_BOARD: RaamficheBoard = {
  status: "missing-file",
  documentId: null,
  layout: "nieuwbouw",
  fiches: [],
  checklist: [],
  materials: [],
};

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

type StoredDocument = {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  key: string | null;
};

async function projectDocuments(user: AuthzUser, projectId: string) {
  denyPartner(user);
  return prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      dossier_status: true,
      raamstudio_started: true,
      material_rows: true,
      documents: {
        where: { document: { deletedAt: null } },
        select: {
          document: {
            select: {
              id: true,
              document_name: true,
              filing_category: true,
              document_system_type: true,
              description: true,
              key: true,
            },
          },
        },
      },
      werffoto_numbering: { select: { photos: true } },
    },
  });
}

function storedDocuments(row: NonNullable<Awaited<ReturnType<typeof projectDocuments>>>): StoredDocument[] {
  return row.documents.map((link) => ({
    id: link.document.id,
    name: link.document.document_name,
    category: link.document.filing_category ?? link.document.document_system_type,
    description: link.document.description,
    key: link.document.key,
  }));
}

function tcRaamFile(documents: readonly StoredDocument[]): StoredDocument | null {
  const files = documents.filter((document) => document.name.toLowerCase().endsWith(".tc-raam"));
  return files.find((document) => document.description === RAAMSTUDIO_DOCUMENT_DESCRIPTION && document.name.startsWith("RaamStudio "))
    ?? files.find((document) => document.description === RAAMSTUDIO_DOCUMENT_DESCRIPTION)
    ?? files.find((document) => document.name.startsWith("RaamStudio "))
    ?? files[0]
    ?? null;
}

async function pageBoxes(
  payload: Record<string, unknown>,
  plans: { id: string; name: string }[],
): Promise<Map<string, PageBox>> {
  const boxes = new Map<string, PageBox>();
  const requests = planPagesToMeasure(payload, plans).slice(0, 8);
  const bytesById = new Map<string, Buffer>();
  for (const request of requests) {
    let bytes = bytesById.get(request.documentId);
    if (!bytes) {
      const read = await readDocumentBytesById(request.documentId).catch(() => null);
      if (!read) continue;
      bytes = read;
      bytesById.set(request.documentId, bytes);
    }
    const box = await planPageBox(bytes, request.page).catch(() => null);
    if (box) boxes.set(`${request.documentId}:${request.page - 1}`, box);
  }
  return boxes;
}

/** Windows from the linked dossier's .tc-raam. Fiches stay empty when that file is absent. The material list still loads. */
export async function getRaamfiches(user: AuthzUser, projectId: string): Promise<RaamficheBoard> {
  if (user.role === "partner") return EMPTY_BOARD;
  const row = await projectDocuments(user, projectId);
  if (!row) return EMPTY_BOARD;
  const storedMaterials = materialRowsFromStored(row.material_rows);
  const documents = storedDocuments(row);
  const file = tcRaamFile(documents);
  if (!file) return { ...EMPTY_BOARD, materials: storedMaterials };
  const bytes = await readDocumentBytesById(file.id).catch(() => null);
  if (!bytes) return { status: "unreadable", documentId: file.id, layout: "nieuwbouw", fiches: [], checklist: [], materials: storedMaterials };
  let payload: Record<string, unknown>;
  try {
    payload = await readRaamstudioPayload(bytes);
  } catch (error) {
    if (error instanceof RaamstudioFileError) return { status: "unreadable", documentId: file.id, layout: "nieuwbouw", fiches: [], checklist: [], materials: storedMaterials };
    throw error;
  }
  const started = raamstudioWorkStarted(payload);
  if (row.raamstudio_started !== started) {
    await prismadb.crm_Opportunities.update({
      where: { id: projectId },
      data: { raamstudio_started: started },
    }).catch(() => undefined);
  }
  const plans = plansOnDossier(documents).filter((plan) => plan.kind === "plan").map((plan) => ({ id: plan.id, name: plan.name }));
  const stored = parseStoredPhotos(row.werffoto_numbering?.photos);
  const annotations = new Map(stored.map((photo) => [photo.documentId, photo.annotations]));
  const photos = documents.flatMap((document) => {
    if (!isWerffotoFileName(document.name)) return [];
    const offerte = werffotoVisibleInScope(document.category, "offerte");
    const project = werffotoVisibleInScope(document.category, "projectleiding");
    const folder = document.category === "FOTOS_OFFERTE"
      ? "offerte" as const
      : document.category === "FOTOS_PROJECTLEIDING"
        ? "projectleiding" as const
        : offerte || project
          ? "unassigned" as const
          : null;
    if (!folder) return [];
    return [{
      documentId: document.id,
      name: document.name,
      url: `${documentFileRoute(document.id)}${werffotoDisplayQuery(document.name)}`,
      annotations: annotations.get(document.id) ?? [],
      folder,
    }];
  });
  const boxes = await pageBoxes(payload, plans);
  const fiches = raamfichesFromPayload(payload, plans, photos, boxes);
  return {
    status: fiches.length ? "ready" : "empty",
    documentId: file.id,
    layout: raamficheLayout(payload),
    fiches,
    checklist: checklistForWindows(fiches.map((fiche) => fiche.number), postInstallRows(payload)),
    materials: mergeMaterialRows(materialRowsFromPayload(payload), storedMaterials),
  };
}

/** Store one remark in the .tc-raam. Unknown window numbers are refused. */
export async function saveRaamficheNote(user: AuthzUser, projectId: string, number: string, note: string): Promise<void> {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  if (typeof note !== "string" || typeof number !== "string") throw new SalesError("invalidNumber");
  const row = await projectDocuments(user, projectId);
  if (!row) throw new SalesError("notFound");
  if (row.dossier_status === "VERLOREN") throw new SalesError("terminal");
  const documents = storedDocuments(row);
  const file = tcRaamFile(documents);
  if (!file) throw new SalesError("missingFile");
  const bytes = await readDocumentBytesById(file.id);
  if (!bytes) throw new SalesError("missingFile");
  let payload: Record<string, unknown>;
  try {
    payload = await readRaamstudioPayload(bytes);
  } catch {
    throw new SalesError("unreadable");
  }
  const next = withProjectleaderNote(payload, number, note);
  if (!next) throw new SalesError("invalidNumber");
  let archive: Buffer;
  try {
    archive = replaceProjectJson(bytes, next);
  } catch (error) {
    if (error instanceof ProjectJsonError) throw new SalesError("file");
    throw error;
  }
  if (!MINIO_BUCKET) throw new SalesError("file");
  const key = `documents/${randomUUID()}.tc-raam`;
  const stored = await newDocumentFile(key);
  await minioClient.send(new PutObjectCommand({
    Bucket: MINIO_BUCKET,
    Key: key,
    Body: archive,
    ContentType: RAAMSTUDIO_MIME,
  }));
  await prismadb.documents.update({
    where: { id: file.id },
    data: {
      ...stored,
      size: archive.length,
      document_file_mimeType: RAAMSTUDIO_MIME,
    },
  });
  if (file.key && file.key !== key) {
    await minioClient.send(new DeleteObjectCommand({ Bucket: MINIO_BUCKET, Key: file.key })).catch(() => undefined);
  }
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [{ field: "raamfiche_note", old: null, new: number.trim() }],
    userId: user.id,
  });
}

/** Position numbers on the won quotes. A checklist row may use one of these. */
async function positienummers(user: AuthzUser, projectId: string): Promise<string[]> {
  const row = await prismadb.crm_Opportunities.findFirst({
    where: { id: projectId, deletedAt: null },
    select: {
      accepted_quote_id: true,
      quote_families: {
        select: {
          quotes: {
            where: { deletedAt: null },
            select: { id: true, pdf_document_id: true, won_at: true },
          },
        },
      },
    },
  });
  if (!row) return [];
  const pdfIds = new Set<string>();
  for (const family of row.quote_families) {
    for (const quote of family.quotes) {
      if (quote.won_at != null || row.accepted_quote_id === quote.id) pdfIds.add(quote.pdf_document_id);
    }
  }
  const { listQuotePositions } = await import("@/lib/sales/quote-position-service");
  const numbers: string[] = [];
  for (const pdfId of pdfIds) {
    try {
      const positions = await listQuotePositions(user, projectId, pdfId);
      for (const position of positions) {
        const number = position.number.trim();
        if (number) numbers.push(number);
      }
    } catch {
      // A quote that cannot be read does not remove the windows already stored.
    }
  }
  return numbers;
}

/** Store the checklist na plaatsing in the .tc-raam. Unknown window numbers are refused. */
export async function savePostInstallChecklist(
  user: AuthzUser,
  projectId: string,
  rows: PostInstallRow[],
): Promise<void> {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  if (!Array.isArray(rows)) throw new SalesError("invalidNumber");
  const row = await projectDocuments(user, projectId);
  if (!row) throw new SalesError("notFound");
  if (row.dossier_status === "VERLOREN") throw new SalesError("terminal");
  const documents = storedDocuments(row);
  const file = tcRaamFile(documents);
  if (!file) throw new SalesError("missingFile");
  const bytes = await readDocumentBytesById(file.id);
  if (!bytes) throw new SalesError("missingFile");
  let payload: Record<string, unknown>;
  try {
    payload = await readRaamstudioPayload(bytes);
  } catch {
    throw new SalesError("unreadable");
  }
  const next = withPostInstallChecklist(payload, rows, await positienummers(user, projectId));
  if (!next) throw new SalesError("invalidNumber");
  let archive: Buffer;
  try {
    archive = replaceProjectJson(bytes, next);
  } catch (error) {
    if (error instanceof ProjectJsonError) throw new SalesError("file");
    throw error;
  }
  if (!MINIO_BUCKET) throw new SalesError("file");
  const key = `documents/${randomUUID()}.tc-raam`;
  const stored = await newDocumentFile(key);
  await minioClient.send(new PutObjectCommand({
    Bucket: MINIO_BUCKET,
    Key: key,
    Body: archive,
    ContentType: RAAMSTUDIO_MIME,
  }));
  await prismadb.documents.update({
    where: { id: file.id },
    data: {
      ...stored,
      size: archive.length,
      document_file_mimeType: RAAMSTUDIO_MIME,
    },
  });
  if (file.key && file.key !== key) {
    await minioClient.send(new DeleteObjectCommand({ Bucket: MINIO_BUCKET, Key: file.key })).catch(() => undefined);
  }
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [{ field: "post_install_checklist", old: null, new: String(rows.length) }],
    userId: user.id,
  });
}

/** Store the material list on the project. A readable .tc-raam keeps the same rows. The fifteen labels stay in order. */
export async function saveMaterialList(
  user: AuthzUser,
  projectId: string,
  rows: MaterialRow[],
): Promise<void> {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  if (!Array.isArray(rows)) throw new SalesError("invalidMaterial");
  const normalized = withMaterialRows({}, rows);
  if (!normalized) throw new SalesError("invalidMaterial");
  const saved = materialRowsFromPayload(normalized);
  const row = await projectDocuments(user, projectId);
  if (!row) throw new SalesError("notFound");
  if (row.dossier_status === "VERLOREN") throw new SalesError("terminal");
  const documents = storedDocuments(row);
  const file = tcRaamFile(documents);
  if (file) {
    const bytes = await readDocumentBytesById(file.id).catch(() => null);
    if (bytes) {
      let payload: Record<string, unknown> | null = null;
      try {
        payload = await readRaamstudioPayload(bytes);
      } catch (error) {
        if (!(error instanceof RaamstudioFileError)) throw error;
      }
      if (payload) {
        const next = withMaterialRows(payload, saved);
        if (!next) throw new SalesError("invalidMaterial");
        let archive: Buffer;
        try {
          archive = replaceProjectJson(bytes, next);
        } catch (error) {
          if (error instanceof ProjectJsonError) throw new SalesError("file");
          throw error;
        }
        if (!MINIO_BUCKET) throw new SalesError("file");
        const key = `documents/${randomUUID()}.tc-raam`;
        const stored = await newDocumentFile(key);
        await minioClient.send(new PutObjectCommand({
          Bucket: MINIO_BUCKET,
          Key: key,
          Body: archive,
          ContentType: RAAMSTUDIO_MIME,
        }));
        await prismadb.documents.update({
          where: { id: file.id },
          data: {
            ...stored,
            size: archive.length,
            document_file_mimeType: RAAMSTUDIO_MIME,
          },
        });
        if (file.key && file.key !== key) {
          await minioClient.send(new DeleteObjectCommand({ Bucket: MINIO_BUCKET, Key: file.key })).catch(() => undefined);
        }
      }
    }
  }
  await prismadb.crm_Opportunities.update({
    where: { id: projectId },
    data: { material_rows: saved as Prisma.InputJsonValue },
  });
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [{ field: "material_rows", old: null, new: String(saved.length) }],
    userId: user.id,
  });
}

/** Store the werffiche the user already previewed. Each save is a new file. */
export async function saveRaamfichePdf(
  user: AuthzUser,
  projectId: string,
  pdfBase64: string,
): Promise<{ fileName: string }> {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: { id: true, name: true, execution_project_number: true, dossier_status: true },
  });
  if (!row) throw new SalesError("notFound");
  if (row.dossier_status === "VERLOREN") throw new SalesError("terminal");
  const bytes = Buffer.from(pdfBase64, "base64");
  if (bytes.length < 8 || bytes.length > PDF_BYTE_LIMIT || bytes.subarray(0, 5).toString("utf8") !== "%PDF-") {
    throw new SalesError("invalidPdf");
  }
  if (!MINIO_BUCKET) throw new SalesError("file");
  const id = randomUUID();
  const fileName = werffichePdfName(row.name ?? "", row.execution_project_number ?? "", new Date(), id);
  const key = `documents/${id}.pdf`;
  const stored = await newDocumentFile(key);
  await minioClient.send(new PutObjectCommand({
    Bucket: MINIO_BUCKET,
    Key: key,
    Body: bytes,
    ContentType: "application/pdf",
  }));
  const doc = await prismadb.documents.create({
    data: {
      v: 0,
      document_name: fileName,
      description: WERFFICHE_PDF_DESCRIPTION,
      ...stored,
      size: bytes.length,
      document_file_mimeType: "application/pdf",
      document_system_type: systemTypeForFiling(WERFFICHE_PDF_CATEGORY),
      filing_category: WERFFICHE_PDF_CATEGORY,
      processing_status: "PENDING",
      createdBy: user.id,
      assigned_user: user.id,
      opportunities: { create: { opportunity_id: projectId } },
    },
    select: { id: true },
  });
  const documentId = doc.id;
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "relation_added",
    changes: [{ field: "werffiche_pdf", old: null, new: documentId }],
    userId: user.id,
  });
  if (documentId) {
    try {
      await inngest.send({ name: "document/uploaded", data: { documentId } });
    } catch (error) {
      console.error("[raamfiche] document enrich event failed", error);
    }
  }
  return { fileName };
}
