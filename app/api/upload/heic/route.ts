import { randomUUID } from "crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth-server";
import { heicToJpeg, isHeicDocument } from "@/lib/documents/heic";
import { MINIO_BUCKET, MINIO_PUBLIC_URL, minioClient } from "@/lib/minio";
import { canonicalUploadType } from "@/lib/upload-content-types";

const MAX_BYTES = 8 * 1024 * 1024;
const DIRECT_FOLDERS = new Set(["avatars", "images"]);

/** Profile and image uploads are shown from their storage URL, so HEIC is stored as JPEG. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "");
  if (!(file instanceof File) || !DIRECT_FOLDERS.has(folder)) {
    return NextResponse.json({ error: "Bestand ontbreekt" }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Bestand is te groot" }, { status: 400 });
  }
  const mimeType = canonicalUploadType(file.name, file.type);
  if (!mimeType || !isHeicDocument(file.name, mimeType)) {
    return NextResponse.json({ error: "Dit bestandstype is niet toegestaan" }, { status: 400 });
  }

  const jpeg = await heicToJpeg(Buffer.from(await file.arrayBuffer()));
  if (!jpeg) return NextResponse.json({ error: "HEIC kon niet als foto gelezen worden" }, { status: 400 });

  const key = `${folder}/${randomUUID()}.jpg`;
  try {
    await minioClient.send(
      new PutObjectCommand({
        Bucket: MINIO_BUCKET,
        Key: key,
        Body: jpeg,
        ContentType: "image/jpeg",
      }),
    );
  } catch (error) {
    console.error("Failed to store HEIC upload:", error);
    return NextResponse.json({ error: "Failed to store upload" }, { status: 500 });
  }

  return NextResponse.json({
    fileUrl: `${MINIO_PUBLIC_URL}/${MINIO_BUCKET}/${key}`,
    key,
    contentType: "image/jpeg",
  });
}
