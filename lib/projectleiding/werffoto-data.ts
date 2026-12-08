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
import { systemTypeForFiling, type DossierDocumentCategory } from "@/lib/sales/labels";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import {
  numberedPdfDocument,
  photoProjectArchive,
  werffotoArchiveTarget,
  WERFFOTO_OFFERTE_DESCRIPTION,
  WERFFOTO_OFFERTE_FILE,
  WERFFOTO_OFFERTE_PDF_DESCRIPTION,
  WERFFOTO_PDF_DESCRIPTION,
  WERFFOTO_PROJECT_PDF_DESCRIPTION,
  type PhotoProjectLabel,
} from "./werffoto-archive";
import { numberedPdfName } from "./werffoto-pdf";
import {
  applyOffertePhotoRecords,
  draftFromPhotoProject,
  renovationRecords,
  type RenovationLabelInput,
  type RenovationMeasureInput,
} from "./renovation-calculatie";
import { RAAMSTUDIO_DOCUMENT_DESCRIPTION } from "@/lib/raamstudio/workspace-model";
import { RaamstudioFileError, readRaamstudioPayload, readZipProjectJson } from "@/lib/raamstudio/read-project";
import { ProjectJsonError, replaceProjectJson } from "@/lib/raamstudio/project-archive";
import {
  calculationWindowNumbers,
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
  /** Window numbers already stored on the RaamStudio project. Empty outside projectleiding. */
  projectNumbers: string[];
  /** Set on a renovation dossier. Null on projectleiding and on other dossiers. */
  renovation: { measures: RenovationMeasureInput[]; labels: RenovationLabelInput[] } | null;
  /** Numbered-photo PDF already stored with the photos of this scope. */
  numberedPdf: { id: string; name: string; url: string } | null;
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
      project_group: true,
      assigned_account: { select: { name: true } },
      documents: {
        where: { document: { deletedAt: null } },
        select: {
          document: {
            select: {
              id: true,
              document_name: true,
              description: true,
              filing_category: true,
              document_system_type: true,
            },
          },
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
  const pdf = numberedPdfDocument(row.documents.map((link) => link.document), photoScope);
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
    projectNumbers: photoScope === "projectleiding"
      ? await projectWindowNumbers(row.documents.map((link) => link.document))
      : [],
    renovation: row.project_group === "RENOVATIE" && photoScope === "offerte"
      ? await renovationPayload(row.documents.map((link) => link.document))
      : null,
    numberedPdf: pdf
      ? { id: pdf.id, name: pdf.document_name, url: documentFileRoute(pdf.id) }
      : null,
  };
}

async function projectWindowNumbers(
  documents: readonly { id: string; document_name: string; description: string | null }[],
): Promise<string[]> {
  const files = documents.filter((document) => document.document_name.toLowerCase().endsWith(".tc-raam"));
  const file = files.find((document) => document.description === RAAMSTUDIO_DOCUMENT_DESCRIPTION && document.document_name.startsWith("RaamStudio "))
    ?? files.find((document) => document.description === RAAMSTUDIO_DOCUMENT_DESCRIPTION)
    ?? files.find((document) => document.document_name.startsWith("RaamStudio "))
    ?? files[0];
  if (!file) return [];
  const bytes = await readDocumentBytesById(file.id).catch(() => null);
  if (!bytes) return [];
  try {
    return calculationWindowNumbers(await readRaamstudioPayload(bytes));
  } catch (error) {
    if (error instanceof RaamstudioFileError) return [];
    throw error;
  }
}

async function renovationPayload(documents: readonly { id: string; document_name: string; description: string | null }[]) {
  const file = documents.find((document) => document.description === WERFFOTO_OFFERTE_DESCRIPTION)
    ?? documents.find((document) => document.document_name === WERFFOTO_OFFERTE_FILE);
  if (!file) return null;
  const bytes = await readDocumentBytesById(file.id).catch(() => null);
  if (!bytes) return null;
  try {
    return draftFromPhotoProject(await readZipProjectJson(bytes));
  } catch (error) {
    if (error instanceof RaamstudioFileError) return null;
    throw error;
  }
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
        select: { document: { select: { id: true, document_name: true, description: true, filing_category: true, document_system_type: true } } },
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
  const visible = new Set(visibleIds);
  for (const photo of images) {
    if (!visible.has(photo.id)) continue;
    const bytes = await readDocumentBytesById(photo.id);
    if (!bytes) throw new SalesError("missingFile");
    if (bytes.length > PHOTO_BYTE_LIMIT) throw new SalesError("tooLarge");
    packed.push({
      name: names.get(photo.id) ?? "foto.jpg",
      bytes,
      annotations: annotations.get(photo.id) ?? [],
    });
  }
  const target = werffotoArchiveTarget(photoScope);
  const previous = row.documents.map((link) => link.document).find((document) => (
    document.description === target.description
    || target.legacyDescriptions.includes(document.description ?? "")
    || document.document_name === target.fileName
  ));
  const kept = await keptPhotoExtras(previous?.id);
  const archive = photoProjectArchive({
    floorCode: saved.floorCode,
    nextNumber: saved.nextNumber,
    application: photoScope === "offerte"
      ? "Thielemans & Co RaamStudio Offerte"
      : "Thielemans & Co RaamStudio Projectleiding",
    measurements: kept.measurements,
    photos: packed.map((photo) => ({
      ...photo,
      infoLabels: kept.labels.get(photo.name) ?? [],
    })),
  });
  await storeProjectFile(user, projectId, {
    bytes: archive,
    fileName: target.fileName,
    description: target.description,
    legacyDescriptions: target.legacyDescriptions,
    category: target.category,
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
  return { fileName: target.fileName };
}

export async function saveWerffotoPdf(
  user: AuthzUser,
  projectId: string,
  pdfBase64: string,
  photoScope: WerffotoPhotoScope,
): Promise<{ fileName: string; documentId: string }> {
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
  const target = werffotoArchiveTarget(photoScope);
  const fileName = numberedPdfName(row.name ?? "", row.execution_project_number ?? row.dossier_number ?? "", photoScope);
  const documentId = await storeProjectFile(user, projectId, {
    bytes,
    fileName,
    description: photoScope === "offerte" ? WERFFOTO_OFFERTE_PDF_DESCRIPTION : WERFFOTO_PROJECT_PDF_DESCRIPTION,
    legacyDescriptions: photoScope === "projectleiding" ? [WERFFOTO_PDF_DESCRIPTION] : [],
    category: target.category,
    mime: "application/pdf",
    extension: "pdf",
    auditField: "werffoto_pdf",
  });
  return { fileName, documentId };
}

async function keptPhotoExtras(documentId: string | undefined): Promise<{
  measurements: unknown[];
  labels: Map<string, PhotoProjectLabel[]>;
}> {
  const labels = new Map<string, PhotoProjectLabel[]>();
  if (!documentId) return { measurements: [], labels };
  const bytes = await readDocumentBytesById(documentId).catch(() => null);
  if (!bytes) return { measurements: [], labels };
  try {
    const payload = await readZipProjectJson(bytes);
    const measurements = Array.isArray(payload.renovation_measurements) ? payload.renovation_measurements : [];
    if (Array.isArray(payload.photos)) {
      for (const photo of payload.photos) {
        if (!photo || typeof photo !== "object" || Array.isArray(photo)) continue;
        const name = "name" in photo && typeof photo.name === "string" ? photo.name : "";
        const stored = "info_labels" in photo && Array.isArray(photo.info_labels) ? photo.info_labels : [];
        const parsed = stored.flatMap((label): PhotoProjectLabel[] => {
          if (!label || typeof label !== "object" || Array.isArray(label)) return [];
          const text = "text" in label && typeof label.text === "string" ? label.text.trim() : "";
          const x = "x" in label && typeof label.x === "number" ? label.x : null;
          const y = "y" in label && typeof label.y === "number" ? label.y : null;
          if (!name || !text || x == null || y == null) return [];
          const category = "category" in label && typeof label.category === "string" ? label.category : undefined;
          return [{ text, x, y, ...(category ? { category } : {}) }];
        });
        if (parsed.length) labels.set(name, parsed);
      }
    }
    return { measurements, labels };
  } catch (error) {
    if (error instanceof RaamstudioFileError) return { measurements: [], labels };
    throw error;
  }
}

async function storeProjectFile(
  user: AuthzUser,
  projectId: string,
  file: {
    bytes: Buffer;
    fileName: string;
    description: string;
    legacyDescriptions?: string[];
    category: DossierDocumentCategory;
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
  const descriptions = [file.description, ...(file.legacyDescriptions ?? [])];
  const existing = await prismadb.documents.findFirst({
    where: {
      deletedAt: null,
      description: { in: descriptions },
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
        filing_category: file.category,
        document_system_type: systemTypeForFiling(file.category),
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
        document_system_type: systemTypeForFiling(file.category),
        filing_category: file.category,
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
  if (!documentId) throw new SalesError("file");
  try {
    await inngest.send({ name: "document/uploaded", data: { documentId } });
  } catch (error) {
    console.error("[werffoto] document enrich event failed", error);
  }
  return documentId;
}

/** Write maten and raaminfo into the offerte photo project. That file is not the RaamStudio .tc-raam. */
export async function saveRenovationCalculatie(
  user: AuthzUser,
  dossierId: string,
  input: {
    photos: { name: string; annotations: PhotoAnnotation[] }[];
    measures: RenovationMeasureInput[];
    labels: RenovationLabelInput[];
  },
): Promise<void> {
  denyPartner(user);
  await guardProjectWrite(user, dossierId);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: { id: dossierId, is_dossier: true, project_group: "RENOVATIE", ...projectReadWhere(user) },
    select: {
      id: true,
      dossier_number: true,
      name: true,
      dossier_status: true,
      documents: {
        where: { document: { deletedAt: null } },
        select: { document: { select: { id: true, document_name: true, description: true, key: true } } },
      },
    },
  });
  if (!row) throw new SalesError("notFound");
  if (row.dossier_status === "VERLOREN") throw new SalesError("terminal");
  const records = renovationRecords(input);
  const target = werffotoArchiveTarget("offerte");
  const file = row.documents.map((link) => link.document).find((document) => (
    document.description === target.description || document.document_name === target.fileName
  ));
  let archive: Buffer;
  if (file) {
    const bytes = await readDocumentBytesById(file.id);
    if (!bytes) throw new SalesError("missingFile");
    let payload: Record<string, unknown>;
    try {
      payload = await readZipProjectJson(bytes);
    } catch {
      throw new SalesError("unreadable");
    }
    try {
      archive = replaceProjectJson(bytes, applyOffertePhotoRecords(payload, records));
    } catch (error) {
      if (error instanceof ProjectJsonError) throw new SalesError("file");
      throw error;
    }
  } else {
    const wanted = new Map(records.renovation_photos.map((photo) => [photo.name, photo]));
    const packed: { name: string; bytes: Buffer; annotations: PhotoAnnotation[]; infoLabels: PhotoProjectLabel[] }[] = [];
    for (const link of row.documents) {
      const name = link.document.document_name;
      const photo = wanted.get(name);
      if (!photo || !isWerffotoFileName(name)) continue;
      const bytes = await readDocumentBytesById(link.document.id);
      if (!bytes) continue;
      packed.push({
        name,
        bytes,
        annotations: photo.annotations,
        infoLabels: photo.info_labels,
      });
    }
    if (!packed.length) throw new SalesError("missingFile");
    archive = photoProjectArchive({
      floorCode: "0",
      nextNumber: "0.1",
      application: "Thielemans & Co RaamStudio Offerte",
      measurements: records.renovation_measurements,
      photos: packed,
    });
  }
  await storeProjectFile(user, dossierId, {
    bytes: archive,
    fileName: target.fileName,
    description: target.description,
    category: target.category,
    mime: "application/zip",
    extension: "tc-foto",
    auditField: "werffoto_offerte",
  });
  await writeAuditLog({
    entityType: "opportunity",
    entityId: dossierId,
    action: "updated",
    changes: [{ field: "renovation_calculatie", old: null, new: String(records.renovation_measurements.length) }],
    userId: user.id,
  });
}
