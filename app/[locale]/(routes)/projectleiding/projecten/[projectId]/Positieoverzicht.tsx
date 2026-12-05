"use client";

import { useEffect, useState } from "react";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import type { PositieFile } from "@/lib/projectleiding/positieoverzicht";

const PAGE_CAP = 24;

function PdfPages({ file }: { file: PositieFile }) {
  const [pages, setPages] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPages(null);
    setFailed(false);
    void fetch(`/api/crm/raamstudio/plan-page?documentId=${encodeURIComponent(file.id)}&page=1&px=1536`)
      .then((response) => {
        if (!response.ok) throw new Error("pdf");
        const count = Number(response.headers.get("X-Plan-Pages") ?? "1");
        if (!cancelled) setPages(Number.isInteger(count) && count > 0 ? count : 1);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  if (failed) return <p className="text-[13px] text-muted-foreground">Het positieoverzicht kon niet worden getoond.</p>;
  if (pages == null) return <p className="text-[13px] text-muted-foreground">Bezig…</p>;
  const shown = Math.min(pages, PAGE_CAP);
  return (
    <div className="space-y-2">
      {Array.from({ length: shown }, (_, index) => (
        // Each image is one page of the file that was dropped in Bestanden.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={index}
          src={`/api/crm/raamstudio/plan-page?documentId=${encodeURIComponent(file.id)}&page=${index + 1}&px=1536`}
          alt={`${file.name} pagina ${index + 1}`}
          data-positie-page={index + 1}
          className="h-auto w-full max-w-full rounded border bg-white"
        />
      ))}
      {pages > shown && (
        <p className="text-[12px] text-muted-foreground">De eerste {shown} pagina&apos;s staan hier. Open het bestand voor de rest.</p>
      )}
    </div>
  );
}

function PositieFileView({ file }: { file: PositieFile }) {
  return (
    <div className="space-y-2" data-testid="positie-file" data-file={file.name} data-kind={file.kind}>
      <OpenStoredFile kind="document" id={file.id} name={file.name} className="underline break-all">
        {file.name}
      </OpenStoredFile>
      {file.kind === "pdf" && <PdfPages file={file} />}
      {file.kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/documents/${file.id}/file`}
          alt={file.name}
          className="h-auto w-full max-w-full rounded border bg-white"
        />
      )}
    </div>
  );
}

export function Positieoverzicht({ files }: { files: PositieFile[] }) {
  if (files.length === 0) {
    return (
      <div data-testid="positieoverzicht" data-empty="true">
        <p className="text-[13px] text-muted-foreground">Geen positieoverzicht.</p>
      </div>
    );
  }
  return (
    <div data-testid="positieoverzicht" data-empty="false" className="aspect-[210/297] w-full overflow-y-auto">
      <div className="space-y-4">
        {files.map((file) => <PositieFileView key={file.id} file={file} />)}
      </div>
    </div>
  );
}
