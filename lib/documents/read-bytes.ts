import { GetObjectCommand } from "@aws-sdk/client-s3";

import { isDocumentKey, isUploadThingUrl, keyFromUrl } from "@/lib/documents/file-key";
import { MINIO_BUCKET, MINIO_ENDPOINT, MINIO_PUBLIC_URL, minioClient } from "@/lib/minio";
import { prismadb } from "@/lib/prisma";

/** Bytes of a stored document. Null when the row is gone. Does not delete anything. */
export async function readDocumentBytesById(id: string): Promise<Buffer | null> {
  const stored = await prismadb.documents.findFirst({
    where: { id, deletedAt: null },
    select: { key: true, document_file_url: true, document_name: true },
  });
  if (!stored) return null;
  return documentBytes(stored);
}

async function documentBytes(doc: { key: string | null; document_file_url: string; document_name: string }): Promise<Buffer> {
  if (isUploadThingUrl(doc.document_file_url)) {
    const response = await fetch(doc.document_file_url);
    if (!response.ok) throw new Error("Het bestand kon niet worden gelezen.");
    return Buffer.from(await response.arrayBuffer());
  }
  const key = doc.key || keyFromUrl(doc.document_file_url, MINIO_BUCKET!, [MINIO_PUBLIC_URL, MINIO_ENDPOINT!]);
  if (!key || !isDocumentKey(key) || !MINIO_BUCKET) throw new Error("Het bestand kon niet worden gelezen.");
  const object = await minioClient.send(new GetObjectCommand({ Bucket: MINIO_BUCKET, Key: key }));
  if (!object.Body) throw new Error("Het bestand kon niet worden gelezen.");
  const chunks: Buffer[] = [];
  for await (const chunk of object.Body as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}
