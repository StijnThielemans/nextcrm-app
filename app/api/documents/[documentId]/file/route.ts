import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextRequest, NextResponse } from "next/server";
import {
  requireAuthenticated,
  assertCanReadDocument,
  unauthorizedResponse,
  notFoundOrForbiddenResponse,
  AuthenticationError,
  AuthorizationError,
} from "@/lib/authz";
import { prismaBase } from "@/lib/prisma-base";
import { MINIO_BUCKET, MINIO_ENDPOINT, MINIO_PUBLIC_URL, minioClient } from "@/lib/minio";
import {
  documentContentDisposition,
  inlineDocumentType,
  isDocumentKey,
  isUploadThingUrl,
  keyFromUrl,
} from "@/lib/documents/file-key";
import { heicToJpeg, isHeicDocument, jpegFileName } from "@/lib/documents/heic";
import { desktopOpenHeaders } from "@/lib/documents/open-file";
import { verifyOpenToken } from "@/lib/documents/open-token";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ documentId: string }> }
) {
  const { documentId } = await params;
  const open = request.nextUrl.searchParams.get("open");
  // Desktop Word and Adobe fetch this URL without the session cookie.
  // The token is only for this one file and expires quickly. A missing or
  // bad token still needs a normal login, same as before.
  let openedByToken = false;
  if (open) {
    try {
      openedByToken = verifyOpenToken(open, "document", documentId);
    } catch {
      openedByToken = false;
    }
  }
  if (!openedByToken) {
    let user;
    try {
      user = await requireAuthenticated({ partner: true });
    } catch (e) {
      if (e instanceof AuthenticationError) return unauthorizedResponse();
      throw e;
    }

    try {
      await assertCanReadDocument(user, documentId);
    } catch (e) {
      if (e instanceof AuthorizationError) return notFoundOrForbiddenResponse();
      throw e;
    }
  }

  // prismaBase: prismadb maps document_file_url to this route for clients.
  const doc = await prismaBase.documents.findUnique({
    where: { id: documentId },
    select: { key: true, document_file_url: true, document_name: true, document_file_mimeType: true },
  });
  if (!doc) return notFoundOrForbiddenResponse();

  if (isUploadThingUrl(doc.document_file_url)) {
    // Not in our bucket: the old host still serves it.
    return NextResponse.redirect(doc.document_file_url);
  }

  const key =
    doc.key ||
    keyFromUrl(doc.document_file_url, MINIO_BUCKET!, [MINIO_PUBLIC_URL, MINIO_ENDPOINT!]);
  if (!key || !isDocumentKey(key) || !MINIO_BUCKET) return notFoundOrForbiddenResponse();

  // Same origin as the page. A redirect to the bucket host is unreachable
  // for anyone who is not on the storage machine, so the click never opens.
  let object;
  try {
    object = await minioClient.send(new GetObjectCommand({ Bucket: MINIO_BUCKET, Key: key }));
  } catch {
    return notFoundOrForbiddenResponse();
  }
  if (!object.Body) return notFoundOrForbiddenResponse();

  // Browsers do not draw HEIC. Every view of the file gets a JPEG. The stored
  // object stays HEIC; ?original=1 is the raw file.
  const original = request.nextUrl.searchParams.get("original") === "1";
  if (!original && isHeicDocument(doc.document_name, doc.document_file_mimeType)) {
    let raw: Uint8Array | null = null;
    try {
      raw = await readObjectBytes(object.Body);
      const jpeg = await heicToJpeg(raw);
      if (jpeg) {
        const headers = new Headers({
          "Content-Type": "image/jpeg",
          "Content-Disposition": documentContentDisposition(jpegFileName(doc.document_name), true),
          "Content-Length": String(jpeg.length),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store",
        });
        if (openedByToken) headers.set("Referrer-Policy", "no-referrer");
        return new NextResponse(new Uint8Array(jpeg), { headers });
      }
    } catch (error) {
      console.error("[documents] heic display", error);
    }
    if (raw) {
      const headers = new Headers({
        "Content-Type": "application/octet-stream",
        "Content-Disposition": documentContentDisposition(doc.document_name, false),
        "Content-Length": String(raw.byteLength),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      });
      return new NextResponse(raw, { headers });
    }
  }

  const desktop = openedByToken
    ? desktopOpenHeaders(doc.document_name, doc.document_file_mimeType)
    : null;
  const inlineType = desktop ? desktop.contentType : inlineDocumentType(doc.document_file_mimeType);
  const headers = new Headers({
    "Content-Type": inlineType ?? "application/octet-stream",
    "Content-Disposition": documentContentDisposition(doc.document_name, desktop ? desktop.inline : inlineType != null),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  });
  if (openedByToken) headers.set("Referrer-Policy", "no-referrer");
  if (object.ContentLength != null) headers.set("Content-Length", String(object.ContentLength));

  return new NextResponse(object.Body.transformToWebStream(), { headers });
}

async function readObjectBytes(body: {
  transformToByteArray?: () => Promise<Uint8Array>;
  transformToWebStream?: () => ReadableStream<Uint8Array>;
}): Promise<Uint8Array> {
  if (typeof body.transformToByteArray === "function") return body.transformToByteArray();
  if (typeof body.transformToWebStream !== "function") throw new Error("empty body");
  const reader = body.transformToWebStream().getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const step = await reader.read();
    if (step.done) break;
    if (step.value) {
      chunks.push(step.value);
      total += step.value.byteLength;
    }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
