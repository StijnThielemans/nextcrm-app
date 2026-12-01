"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { canonicalUploadType } from "@/lib/upload-content-types";
import { cn } from "@/lib/utils";
import { UploadCloud, Loader2 } from "lucide-react";

interface MinioUploaderProps {
  folder: "avatars" | "images" | "documents";
  accept?: Record<string, string[]>;
  maxSizeMB?: number;
  onUploadComplete: (url: string, key: string) => void;
  onUploadError?: (error: string) => void;
}

export function MinioUploader({
  folder,
  accept,
  maxSizeMB = 64,
  onUploadComplete,
  onUploadError,
}: MinioUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      setUploading(true);
      setProgress("Requesting upload URL...");

      try {
        // Step 1: Get presigned URL from our server
        const contentType = canonicalUploadType(file.name, file.type);
        if (!contentType) throw new Error("Dit bestandstype is niet toegestaan.");
        // Avatars and image uploads are shown from their storage URL. Store a JPEG.
        if ((contentType === "image/heic" || contentType === "image/heif") && (folder === "avatars" || folder === "images")) {
          setProgress("Foto omzetten...");
          const form = new FormData();
          form.set("file", file);
          form.set("folder", folder);
          const converted = await fetch("/api/upload/heic", { method: "POST", body: form });
          if (!converted.ok) throw new Error("HEIC kon niet als foto gelezen worden");
          const stored = (await converted.json()) as { fileUrl: string; key: string };
          setProgress(null);
          onUploadComplete(stored.fileUrl, stored.key);
          return;
        }
        const res = await fetch("/api/upload/presigned-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: file.name,
            contentType,
            folder,
          }),
        });

        if (!res.ok) throw new Error("Failed to get upload URL");
        const signed = (await res.json()) as { presignedUrl: string; fileUrl: string; key: string; contentType?: string };
        const { presignedUrl, fileUrl, key } = signed;
        const storedType = signed.contentType || contentType;

        setProgress("Uploading...");

        // Step 2: PUT file directly to MinIO
        const uploadRes = await fetch(presignedUrl, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": storedType },
        });

        if (!uploadRes.ok) throw new Error("Upload to storage failed");

        setProgress(null);
        onUploadComplete(fileUrl, key);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        setProgress(null);
        onUploadError?.(msg);
      } finally {
        setUploading(false);
      }
    },
    [folder, onUploadComplete, onUploadError]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    maxFiles: 1,
    maxSize: maxSizeMB * 1024 * 1024,
    accept,
    disabled: uploading,
  });

  return (
    <div
      {...getRootProps()}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center cursor-pointer transition-colors",
        isDragActive ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50",
        uploading && "opacity-60 cursor-not-allowed"
      )}
    >
      <input {...getInputProps()} />
      {uploading ? (
        <>
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{progress}</p>
        </>
      ) : (
        <>
          <UploadCloud className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {isDragActive ? "Drop file here" : "Drag & drop or click to upload"}
          </p>
          <p className="text-xs text-muted-foreground/60">Max {maxSizeMB}MB</p>
        </>
      )}
    </div>
  );
}
