import { randomUUID } from "crypto";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Prisma } from "@prisma/client";
import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz/session";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { documentFileRoute } from "@/lib/documents/file-key";
import { newDocumentFile } from "@/lib/documents/new-document-file";
import { inngest } from "@/inngest/client";
import { MINIO_BUCKET, minioClient } from "@/lib/minio";
import { prismadb } from "@/lib/prisma";
import { readDocumentBytesById } from "@/lib/documents/read-bytes";
import { SalesError } from "@/lib/sales/errors";
import { systemTypeForFiling } from "@/lib/sales/labels";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import {
  photoProjectArchive,
  WERFFOTO_PDF_DESCRIPTION,
  WERFFOTO_PROJECT_DESCRIPTION,
  WERFFOTO_PROJECT_FILE,
} from "./werffoto-archive";
import { numberedPdfName } from "./werffoto-pdf";
import {
  isWerffotoFileName,
  mergeWerffotoPhotos,
  numberingToSave,
  parseStoredPhotos,
  werffotoDisplayQuery,
  werffotoVisibleInScope,
  type PhotoAnnotation,
  type PhotoPoint,
  type WerffotoPhotoScope,
  type WerffotoSaveInput,
} from "./werffoto-numbering";

const PHOTO_BYTE_LIMIT = 25_000_000;
const PDF_BYTE_LIMIT = 12_000_000;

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

export type WerffotoPhoto = {
  documentId: string;
  name: string;
  url: string;
  annotations: PhotoAnnotation[];
};

export type WerffotoWorkspace = {
  id: string;
  projectNumber: string | null;
  dossierNumber: string | null;
  name: string | null;
  customer: string | null;
  floorCode: string;
  nextNumber: string;
  photos: WerffotoPhoto[];
  photoScope: WerffotoPhotoScope;
};

function photoCategory(filing: string | null | undefined, systemType: string | null | undefined): string | null {
  const filed = filing?.trim();
  if (filed) return filed;
  const system = systemType?.trim();
  return system || null;
}

export async function getWerffotoWorkspace(
  user: AuthzUser,
  projectId: string,
  photoScope: WerffotoPhotoScope,
): Promise<WerffotoWorkspace | null> {
  denyPartner(user);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      execution_project_number: true,
      dossier_number: true,
      name: true,
      assigned_account: { select: { name: true } },
      documents: {
        where: { document: { deletedAt: null } },
        select: {
          document: { select: { id: true, document_name: true, filing_category: true, document_system_type: true } },
        },
      },
      werffoto_numbering: {
        select: { floor_code: true, next_number: true, photos: true },
      },
    },
  });
  if (!row) return null;
  const documents = row.documents.map((link) => ({
    id: link.document.id,
    name: link.document.document_name,
    category: photoCategory(link.document.filing_category, link.document.document_system_type),
  }));
  const stored = parseStoredPhotos(row.werffoto_numbering?.photos);
  const saved = new Map(stored.map((photo) => [photo.documentId, photo.annotations]));
  const photos = documents.filter((doc) => isWerffotoFileName(doc.name) && werffotoVisibleInScope(doc.category, photoScope)).map((doc) => ({
    documentId: doc.id,
    name: doc.name,
    url: `${documentFileRoute(doc.id)}${werffotoDisplayQuery(doc.name)}`,
    annotations: saved.get(doc.id) ?? [],
  }));
  return {
    id: row.id,
    projectNumber: row.execution_project_number,
    dossierNumber: row.dossier_number,
    name: row.name,
    customer: row.assigned_account?.name ?? null,
    floorCode: row.werffoto_numbering?.floor_code ?? "0",
    nextNumber: row.werffoto_numbering?.next_number ?? "0.1",
    photos,
    photoScope,
  };
}

/** One local SAM 2 click on the shape under the point. The photo stays in Bestanden. */
export async function suggestWerffotoOpening(
  user: AuthzUser,
  projectId: string,
  documentId: string,
  x: number,
  y: number,
): Promise<PhotoPoint[] | null> {
  denyPartner(user);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      ...projectReadWhere(user),
    },
    select: {
      documents: {
        where: { document: { id: documentId, deletedAt: null } },
        select: { document: { select: { id: true, document_name: true } } },
      },
    },
  });
  const name = row?.documents[0]?.document.document_name;
  if (!name || !isWerffotoFileName(name)) return null;
  const bytes = await readDocumentBytesById(documentId);
  if (!bytes || bytes.length > PHOTO_BYTE_LIMIT) return null;
  const { segmentOpening } = await import("./opening-sam");
  return segmentOpening(bytes, x, y);
}

export async function saveWerffotoNumbering(
  user: AuthzUser,
  projectId: string,
  input: unknown,
  photoScope: WerffotoPhotoScope,
): Promise<{ fileName: string }> {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      documents: {
        where: { document: { deletedAt: null } },
        select: { document: { select: { id: true, document_name: true, filing_category: true, document_system_type: true } } },
      },
      werffoto_numbering: {
        select: { floor_code: true, next_number: true, photos: true },
      },
    },
  });
  if (!row) throw new SalesError("notFound");
  const images = row.documents.flatMap((link) => {
    const name = link.document.document_name;
    if (!isWerffotoFileName(name)) return [];
    return [{
      id: link.document.id,
      name,
      category: photoCategory(link.document.filing_category, link.document.document_system_type),
    }];
  });
  const visibleIds = images.flatMap((doc) => werffotoVisibleInScope(doc.category, photoScope) ? [doc.id] : []);
  const saved: WerffotoSaveInput | null = numberingToSave(input, visibleIds);
  if (!saved) throw new SalesError("invalidNumber");
  const imageIds = new Set(images.map((doc) => doc.id));
  const merged = mergeWerffotoPhotos(parseStoredPhotos(row.werffoto_numbering?.photos), saved.photos)
    .filter((photo) => imageIds.has(photo.documentId));
  const annotations = new Map(merged.map((photo) => [photo.documentId, photo.annotations]));
  const names = new Map(images.map((doc) => [doc.id, doc.name]));
  const packed: { name: string; bytes: Buffer; annotations: PhotoAnnotation[] }[] = [];
  for (const photo of images) {
    const bytes = await readDocumentBytesById(photo.id);
    if (!bytes) throw new SalesError("missingFile");
    if (bytes.length > PHOTO_BYTE_LIMIT) throw new SalesError("tooLarge");
    packed.push({
      name: names.get(photo.id) ?? "foto.jpg",
      bytes,
      annotations: annotations.get(photo.id) ?? [],
    });
  }
  const archive = photoProjectArchive({
    floorCode: saved.floorCode,
    nextNumber: saved.nextNumber,
    photos: packed,
  });
  await storeProjectFile(user, projectId, {
    bytes: archive,
    fileName: WERFFOTO_PROJECT_FILE,
    description: WERFFOTO_PROJECT_DESCRIPTION,
    mime: "application/zip",
    extension: "tc-foto",
    auditField: "werffoto_project",
  });
  const previousCount = parseStoredPhotos(row.werffoto_numbering?.photos)
    .reduce((sum, photo) => sum + photo.annotations.length, 0);
  const nextCount = merged.reduce((sum, photo) => sum + photo.annotations.length, 0);
  await prismadb.crm_WerffotoNumbering.upsert({
    where: { opportunity_id: projectId },
    create: {
      opportunity_id: projectId,
      floor_code: saved.floorCode,
      next_number: saved.nextNumber,
      photos: merged as unknown as Prisma.InputJsonValue,
    },
    update: {
      floor_code: saved.floorCode,
      next_number: saved.nextNumber,
      photos: merged as unknown as Prisma.InputJsonValue,
    },
  });
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: row.werffoto_numbering ? "updated" : "created",
    changes: [
      { field: "werffoto_floor_code", old: row.werffoto_numbering?.floor_code ?? null, new: saved.floorCode },
      { field: "werffoto_next_number", old: row.werffoto_numbering?.next_number ?? null, new: saved.nextNumber },
      { field: "werffoto_annotations", old: previousCount, new: nextCount },
    ],
    userId: user.id,
  });
  return { fileName: WERFFOTO_PROJECT_FILE };
}

export async function saveWerffotoPdf(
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
      ...projectReadWhere(user),
    },
    select: { id: true, name: true, execution_project_number: true, dossier_number: true },
  });
  if (!row) throw new SalesError("notFound");
  const bytes = Buffer.from(pdfBase64, "base64");
  if (bytes.length < 8 || bytes.length > PDF_BYTE_LIMIT || bytes.subarray(0, 5).toString("utf8") !== "%PDF-") {
    throw new SalesError("invalidPdf");
  }
  const fileName = numberedPdfName(row.name ?? "", row.execution_project_number ?? row.dossier_number ?? "");
  await storeProjectFile(user, projectId, {
    bytes,
    fileName,
    description: WERFFOTO_PDF_DESCRIPTION,
    mime: "application/pdf",
    extension: "pdf",
    auditField: "werffoto_pdf",
  });
  return { fileName };
}

async function storeProjectFile(
  user: AuthzUser,
  projectId: string,
  file: {
    bytes: Buffer;
    fileName: string;
    description: string;
    mime: string;
    extension: string;
    auditField: string;
  },
) {
  if (!MINIO_BUCKET) throw new SalesError("file");
  const key = `documents/${randomUUID()}.${file.extension}`;
  const stored = await newDocumentFile(key);
  await minioClient.send(new PutObjectCommand({
    Bucket: MINIO_BUCKET,
    Key: key,
    Body: file.bytes,
    ContentType: file.mime,
  }));
  const existing = await prismadb.documents.findFirst({
    where: {
      deletedAt: null,
      description: file.description,
      opportunities: { some: { opportunity_id: projectId } },
    },
    select: { id: true, key: true },
  });
  let documentId = existing?.id;
  if (existing) {
    await prismadb.documents.update({
      where: { id: existing.id },
      data: {
        document_name: file.fileName,
        description: file.description,
        ...stored,
        size: file.bytes.length,
        document_file_mimeType: file.mime,
        filing_category: "FOTOS",
        document_system_type: systemTypeForFiling("FOTOS"),
      },
    });
    await writeAuditLog({
      entityType: "opportunity",
      entityId: projectId,
      action: "updated",
      changes: [{ field: file.auditField, old: existing.id, new: existing.id }],
      userId: user.id,
    });
  } else {
    const doc = await prismadb.documents.create({
      data: {
        v: 0,
        document_name: file.fileName,
        description: file.description,
        ...stored,
        size: file.bytes.length,
        document_file_mimeType: file.mime,
        document_system_type: systemTypeForFiling("FOTOS"),
        filing_category: "FOTOS",
        processing_status: "PENDING",
        createdBy: user.id,
        assigned_user: user.id,
        opportunities: { create: { opportunity_id: projectId } },
      },
      select: { id: true },
    });
    documentId = doc.id;
    await writeAuditLog({
      entityType: "opportunity",
      entityId: projectId,
      action: "relation_added",
      changes: [{ field: file.auditField, old: null, new: doc.id }],
      userId: user.id,
    });
  }
  if (existing?.key && existing.key !== key) {
    await minioClient.send(new DeleteObjectCommand({ Bucket: MINIO_BUCKET, Key: existing.key })).catch(() => undefined);
  }
  if (!documentId) return;
  try {
    await inngest.send({ name: "document/uploaded", data: { documentId } });
  } catch (error) {
    console.error("[werffoto] document enrich event failed", error);
  }
}
