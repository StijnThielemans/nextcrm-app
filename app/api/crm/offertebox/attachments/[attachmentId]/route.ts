import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextRequest, NextResponse } from "next/server";
import {
  AuthenticationError,
  requireAuthenticated,
  unauthorizedResponse,
  notFoundOrForbiddenResponse,
} from "@/lib/authz";
import { prismadb } from "@/lib/prisma";
import { MINIO_BUCKET, minioClient } from "@/lib/minio";
import { desktopOpenHeaders } from "@/lib/documents/open-file";
import { verifyOpenToken } from "@/lib/documents/open-token";
import { inlineAttachmentType } from "@/lib/sales/aanvraag-mail";
import { SalesError } from "@/lib/sales/errors";
import { assertCanReadOfferteboxAttachment } from "@/lib/sales/offertebox-access";
import { heicToJpeg, isHeicDocument, jpegFileName, looksLikeHeic } from "@/lib/documents/heic";
import { attachmentDisposition, imageContentType, isOfferteboxStorageKey } from "@/lib/sales/offertebox-mail";

export async function GET(request: NextRequest, { params }: { params: Promise<{ attachmentId: string }> }) {
  const { attachmentId } = await params;
  const open = request.nextUrl.searchParams.get("open");
  let openedByToken = false;
  if (open) {
    try {
      openedByToken = verifyOpenToken(open, "attachment", attachmentId);
    } catch {
      openedByToken = false;
    }
  }
  if (!openedByToken) {
    try {
      const user = await requireAuthenticated();
      if (user.role === "partner") return notFoundOrForbiddenResponse();
      await assertCanReadOfferteboxAttachment(user, attachmentId);
    } catch (error) {
      if (error instanceof AuthenticationError) return unauthorizedResponse();
      if (error instanceof SalesError) return notFoundOrForbiddenResponse();
      throw error;
    }
  }

  const attachment = await prismadb.crm_OfferteboxAttachments.findUnique({
    where: { id: attachmentId },
    select: { file_name: true, content_type: true, storage_key: true, is_image: true },
  });
  if (!attachment || !isOfferteboxStorageKey(attachment.storage_key) || !MINIO_BUCKET) {
    return notFoundOrForbiddenResponse();
  }

  const object = await minioClient.send(
    new GetObjectCommand({ Bucket: MINIO_BUCKET, Key: attachment.storage_key }),
  );
  if (!object.Body) return notFoundOrForbiddenResponse();
  const stored = Buffer.from(await object.Body.transformToByteArray());
  const heic = attachment.is_image || isHeicDocument(attachment.file_name, attachment.content_type) || looksLikeHeic(stored);
  let bytes = stored;
  let image = heic ? imageContentType(stored) : null;
  let fileName = attachment.file_name;
  if (image === "image/heic" || looksLikeHeic(stored) || isHeicDocument(attachment.file_name, attachment.content_type)) {
    const jpeg = await heicToJpeg(stored);
    if (jpeg) {
      bytes = jpeg;
      image = "image/jpeg";
      fileName = jpegFileName(attachment.file_name);
    }
  }
  const desktop = openedByToken
    ? desktopOpenHeaders(fileName, image ?? attachment.content_type, { isImage: image !== null })
    : null;
  const inlineType = inlineAttachmentType(image, bytes);
  const download = request.nextUrl.searchParams.get("download") === "1";
  const inline = desktop ? true : inlineType !== null && !download;
  const headers: Record<string, string> = {
    "Content-Type": desktop?.contentType ?? inlineType ?? "application/octet-stream",
    "Content-Disposition": attachmentDisposition(fileName, inline),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  };
  if (openedByToken) headers["Referrer-Policy"] = "no-referrer";

  return new NextResponse(new Uint8Array(bytes), { headers });
}
