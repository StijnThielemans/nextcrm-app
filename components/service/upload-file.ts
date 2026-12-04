import { canonicalUploadType } from "@/lib/upload-content-types";
import type { ServiceFileInput } from "@/lib/service/data";

export async function uploadServiceFile(file: File): Promise<ServiceFileInput> {
  const contentType = canonicalUploadType(file.name, file.type);
  if (!contentType) throw new Error("Dit bestandstype is niet toegestaan.");
  const res = await fetch("/api/upload/presigned-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: file.name, contentType, folder: contentType.startsWith("image/") ? "images" : "documents" }),
  });
  if (!res.ok) throw new Error("Upload lukte niet.");
  const signed = (await res.json()) as { presignedUrl: string; key: string; contentType?: string };
  const storedType = signed.contentType || contentType;
  const upload = await fetch(signed.presignedUrl, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": storedType },
  });
  if (!upload.ok) throw new Error("Upload lukte niet.");
  return { key: signed.key, size: file.size, mimeType: storedType, fileName: file.name };
}
