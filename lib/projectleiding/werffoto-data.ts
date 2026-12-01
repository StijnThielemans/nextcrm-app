import { Prisma } from "@prisma/client";
import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz/session";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { documentFileRoute } from "@/lib/documents/file-key";
import { prismaBase } from "@/lib/prisma-base";
import { prismadb } from "@/lib/prisma";
import { SalesError } from "@/lib/sales/errors";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import {
  calculationWindowNumbers,
  isWerffotoFileName,
  numberingToSave,
  parseStoredPhotos,
  type PhotoAnnotation,
  type WerffotoSaveInput,
} from "./werffoto-numbering";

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
  projectNumber: string;
  dossierNumber: string | null;
  name: string | null;
  customer: string | null;
  floorCode: string;
  nextNumber: string;
  photos: WerffotoPhoto[];
  expectedNumbers: string[];
};

async function calculationNumbersFor(documentIds: string[]): Promise<string[]> {
  if (documentIds.length === 0) return [];
  if (!process.env.MINIO_ENDPOINT || !process.env.MINIO_ACCESS_KEY || !process.env.MINIO_SECRET_KEY || !process.env.MINIO_BUCKET) {
    return [];
  }
  try {
    const docs = await prismaBase.documents.findMany({
      where: { id: { in: documentIds }, deletedAt: null },
      select: { id: true, document_name: true, key: true, document_file_url: true },
    });
    const { readRaamstudioPayload } = await import("@/lib/raamstudio/read-project");
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { isDocumentKey, isUploadThingUrl, keyFromUrl } = await import("@/lib/documents/file-key");
    const minio = await import("@/lib/minio");
    const byId = new Map(docs.map((doc) => [doc.id, doc]));
    const expected: string[] = [];
    for (const id of documentIds) {
      const doc = byId.get(id);
      if (!doc || !doc.document_name.toLowerCase().endsWith(".tc-raam")) continue;
      try {
        const bytes = await documentBytes(doc, { GetObjectCommand, isDocumentKey, isUploadThingUrl, keyFromUrl, minio });
        const payload = await readRaamstudioPayload(new Uint8Array(bytes));
        for (const number of calculationWindowNumbers(payload)) {
          if (!expected.includes(number)) expected.push(number);
        }
      } catch {
        // An unreadable calculatie file adds no numbers.
      }
    }
    return expected;
  } catch {
    return [];
  }
}

async function documentBytes(
  doc: { key: string | null; document_file_url: string },
  deps: {
    GetObjectCommand: typeof import("@aws-sdk/client-s3").GetObjectCommand;
    isDocumentKey: (key: string) => boolean;
    isUploadThingUrl: (url: string) => boolean;
    keyFromUrl: (url: string, bucket: string, origins: string[]) => string | null;
    minio: typeof import("@/lib/minio");
  },
): Promise<Buffer> {
  if (deps.isUploadThingUrl(doc.document_file_url)) {
    const response = await fetch(doc.document_file_url);
    if (!response.ok) throw new Error("unread");
    return Buffer.from(await response.arrayBuffer());
  }
  const key = doc.key || deps.keyFromUrl(doc.document_file_url, deps.minio.MINIO_BUCKET!, [deps.minio.MINIO_PUBLIC_URL, deps.minio.MINIO_ENDPOINT!]);
  if (!key || !deps.isDocumentKey(key) || !deps.minio.MINIO_BUCKET) throw new Error("unread");
  const object = await deps.minio.minioClient.send(new deps.GetObjectCommand({ Bucket: deps.minio.MINIO_BUCKET, Key: key }));
  if (!object.Body) throw new Error("unread");
  const chunks: Buffer[] = [];
  for await (const chunk of object.Body as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export async function getWerffotoWorkspace(user: AuthzUser, projectId: string): Promise<WerffotoWorkspace | null> {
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
      assigned_account: { select: { name: true } },
      documents: {
        where: { document: { deletedAt: null } },
        select: {
          document: { select: { id: true, document_name: true } },
        },
      },
      werffoto_numbering: {
        select: { floor_code: true, next_number: true, photos: true },
      },
    },
  });
  if (!row?.execution_project_number) return null;
  const documents = row.documents.map((link) => ({
    id: link.document.id,
    name: link.document.document_name,
  }));
  const stored = parseStoredPhotos(row.werffoto_numbering?.photos);
  const saved = new Map(stored.map((photo) => [photo.documentId, photo.annotations]));
  const photos = documents.filter((doc) => isWerffotoFileName(doc.name)).map((doc) => ({
    documentId: doc.id,
    name: doc.name,
    url: documentFileRoute(doc.id),
    annotations: saved.get(doc.id) ?? [],
  }));
  const tcRaamIds = documents.filter((doc) => doc.name.toLowerCase().endsWith(".tc-raam")).map((doc) => doc.id);
  return {
    id: row.id,
    projectNumber: row.execution_project_number,
    dossierNumber: row.dossier_number,
    name: row.name,
    customer: row.assigned_account?.name ?? null,
    floorCode: row.werffoto_numbering?.floor_code ?? "0",
    nextNumber: row.werffoto_numbering?.next_number ?? "0.1",
    photos,
    expectedNumbers: await calculationNumbersFor(tcRaamIds),
  };
}

export async function saveWerffotoNumbering(user: AuthzUser, projectId: string, input: unknown) {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      documents: {
        where: { document: { deletedAt: null } },
        select: { document: { select: { id: true, document_name: true } } },
      },
      werffoto_numbering: {
        select: { floor_code: true, next_number: true, photos: true },
      },
    },
  });
  if (!row) throw new SalesError("notFound");
  const allowed = row.documents.flatMap((link) => (
    isWerffotoFileName(link.document.document_name) ? [link.document.id] : []
  ));
  const saved: WerffotoSaveInput | null = numberingToSave(input, allowed);
  if (!saved) throw new SalesError("invalidNumber");
  const previousCount = parseStoredPhotos(row.werffoto_numbering?.photos)
    .reduce((sum, photo) => sum + photo.annotations.length, 0);
  const nextCount = saved.photos.reduce((sum, photo) => sum + photo.annotations.length, 0);
  await prismadb.crm_WerffotoNumbering.upsert({
    where: { opportunity_id: projectId },
    create: {
      opportunity_id: projectId,
      floor_code: saved.floorCode,
      next_number: saved.nextNumber,
      photos: saved.photos as unknown as Prisma.InputJsonValue,
    },
    update: {
      floor_code: saved.floorCode,
      next_number: saved.nextNumber,
      photos: saved.photos as unknown as Prisma.InputJsonValue,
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
}
