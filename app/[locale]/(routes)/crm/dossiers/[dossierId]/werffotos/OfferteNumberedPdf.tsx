"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { saveWerffotoPdfAction } from "@/actions/crm/projectleiding/werffotos";
import { renderNumberedPhotoJpeg } from "@/app/[locale]/(routes)/projectleiding/werffotos/[projectId]/WerffotoNumbering";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { documentFileRoute } from "@/lib/documents/file-key";
import { buildNumberedPhotoPdf } from "@/lib/projectleiding/werffoto-pdf";
import type { PhotoAnnotation } from "@/lib/projectleiding/werffoto-numbering";

type SavedPdf = { id: string; name: string; url: string };
type Photo = { name: string; url: string; annotations: PhotoAnnotation[] };

const tap = "inline-flex min-h-11 w-full items-center justify-center rounded-full px-3 text-center text-sm disabled:opacity-60 md:h-8 md:min-h-8 md:w-auto";

function loadPhoto(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth < 1 || image.naturalHeight < 1) reject(new Error("photo"));
      else resolve(image);
    };
    image.onerror = () => reject(new Error("photo"));
    image.src = url;
  });
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index] ?? 0);
  return btoa(binary);
}

function pdfBlob(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: "application/pdf" });
}

/** Preview the numbered site photos, then store that same PDF with the quote photos. */
export function OfferteNumberedPdf({
  dossierId,
  projectName,
  photos,
  savedPdf,
  children,
}: {
  dossierId: string;
  projectName: string;
  photos: readonly Photo[];
  savedPdf: SavedPdf | null;
  children: ReactNode;
}) {
  const t = useTranslations("OffertePhotos");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [storedOverride, setStoredOverride] = useState<SavedPdf | null>(null);
  const stored = storedOverride ?? savedPdf;
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  function replacePreview(url: string | null, bytes: Uint8Array | null) {
    if (previewUrlRef.current && previewUrlRef.current !== url) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = url;
    setPreviewUrl(url);
    setPreviewBytes(bytes);
  }

  async function openPreview() {
    const numbered = photos.flatMap((photo) => {
      const annotations = photo.annotations.filter((item) => item.number.trim());
      if (!annotations.length) return [];
      return [{ name: photo.name, url: photo.url, annotations }];
    });
    if (!numbered.length) {
      setNotice(t("noNumbers"));
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      const pages = [];
      for (const photo of numbered) {
        const image = await loadPhoto(photo.url);
        const rendered = await renderNumberedPhotoJpeg(image, photo.annotations);
        pages.push({ name: photo.name, ...rendered });
      }
      const bytes = await buildNumberedPhotoPdf({ projectName, scope: "offerte", pages });
      replacePreview(URL.createObjectURL(pdfBlob(bytes)), bytes);
    } catch {
      setNotice(t("previewFailed"));
    } finally {
      setPending(false);
    }
  }

  async function savePdf() {
    if (!previewBytes) return;
    setPending(true);
    setNotice(null);
    const result = await saveWerffotoPdfAction(dossierId, { payload: bytesToBase64(previewBytes) }, "offerte");
    setPending(false);
    if ("error" in result && result.error) {
      setNotice(result.error);
      return;
    }
    if ("documentId" in result && result.documentId && "fileName" in result) {
      setStoredOverride({
        id: result.documentId,
        name: result.fileName,
        url: documentFileRoute(result.documentId),
      });
      setNotice(`${t("saved")} ${result.fileName}`);
      return;
    }
    setNotice(t("saved"));
  }

  function openLink(testId?: string) {
    if (!stored) return null;
    return (
      <a
        data-testid={testId}
        href={stored.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${tap} border border-border`}
      >
        {t("openSaved")}
      </a>
    );
  }

  return (
    <div className="space-y-2" data-testid="offerte-numbered-pdf">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        {children}
        <button
          type="button"
          data-testid="renovation-pdf-preview"
          disabled={pending}
          className={`${tap} border border-border bg-background`}
          onClick={() => void openPreview()}
        >
          {pending && previewUrl == null ? t("making") : t("preview")}
        </button>
        {openLink("renovation-pdf-open")}
        {notice && previewUrl == null ? <p className="text-sm" role="status">{notice}</p> : null}
      </div>
      <Dialog open={previewUrl != null} onOpenChange={(open) => { if (!open) replacePreview(null, null); }}>
        <DialogContent
          data-testid="renovation-pdf-dialog"
          className="flex h-[min(92dvh,860px)] w-[min(64rem,calc(100vw-1rem))] max-w-none flex-col gap-3 overflow-hidden p-4 md:p-6"
        >
          <DialogHeader>
            <DialogTitle className="pr-8 text-base">{t("previewTitle")}</DialogTitle>
            <DialogDescription>{t("previewLead")}</DialogDescription>
          </DialogHeader>
          {previewUrl ? (
            <iframe title={t("previewTitle")} src={previewUrl} className="min-h-[40dvh] w-full flex-1 bg-white" />
          ) : null}
          {notice ? <p className="whitespace-pre-wrap text-sm" role="status">{notice}</p> : null}
          <div className="flex shrink-0 flex-col gap-2 md:flex-row md:flex-wrap">
            <button
              type="button"
              data-testid="renovation-pdf-save"
              disabled={pending || !previewBytes}
              className={`${tap} bg-[hsl(var(--tilo-deep))] text-white`}
              onClick={() => void savePdf()}
            >
              {pending ? t("making") : t("savePdf")}
            </button>
            {openLink()}
            <button type="button" className={`${tap} border border-border`} onClick={() => replacePreview(null, null)}>
              {t("close")}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
