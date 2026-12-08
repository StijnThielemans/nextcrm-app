"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { previewWerfficheAction, savePostInstallChecklistAction, saveRaamficheNoteAction, saveRaamfichePdfAction } from "@/actions/crm/projectleiding/raamfiches";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildRaamfichePdf } from "@/lib/projectleiding/raamfiche-pdf";
import { PhotoWithNumbers } from "@/app/[locale]/(routes)/projectleiding/werffotos/PhotoWithNumbers";
import { PlanNumberMark, dossierPaintRadius } from "@/lib/projectleiding/dossier-number-mark";
import type { PostInstallRow } from "@/lib/projectleiding/post-install-checklist";
import { ramenNummers, type FichePhoto, type FichePicture, type Raamfiche, type RaamficheBoard } from "@/lib/projectleiding/raamfiches";
import { VorderingWerkblad } from "./Vordering";
import type { StaatLijn, VorderingView } from "@/lib/projectleiding/vordering";

const column = "flex min-w-0 flex-col gap-1";
const heading = "text-[11px] font-medium text-muted-foreground";
const emptyBox = "flex min-h-24 items-center justify-center rounded-md border border-dashed border-[hsl(215_16%_76%)] px-2 py-3 text-center text-[11px] text-muted-foreground";
const columnCompact = "flex w-56 min-w-56 shrink-0 flex-col gap-0.5";
const noteCompact = "flex w-36 min-w-28 shrink flex-col gap-0.5";
const headingCompact = "line-clamp-2 text-[10px] font-medium leading-tight text-muted-foreground";
const emptyCompact = "flex min-h-16 w-full items-center justify-center rounded border border-dashed border-[hsl(215_16%_76%)] px-1.5 py-1 text-center text-[11px] leading-snug text-muted-foreground";
const thumb = "block h-auto max-h-48 w-auto max-w-full rounded border bg-white object-contain";

function planSrc(picture: FichePicture): string {
  const params = new URLSearchParams({
    documentId: picture.documentId,
    page: String(picture.page),
    px: "1536",
    x: String(picture.clip.x),
    y: String(picture.clip.y),
    w: String(picture.clip.w),
    h: String(picture.clip.h),
  });
  return `/api/crm/raamstudio/plan-page?${params}`;
}

type ImageBox = {
  left: number;
  top: number;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
};

function useImageFrame(resetKey: string) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [box, setBox] = useState<ImageBox | null>(null);

  function measure() {
    const frame = frameRef.current;
    const img = imgRef.current;
    if (!frame || !img) return;
    const outer = frame.getBoundingClientRect();
    const inner = img.getBoundingClientRect();
    if (inner.width < 1 || inner.height < 1 || img.naturalWidth < 1 || img.naturalHeight < 1) return;
    setBox({
      left: inner.left - outer.left,
      top: inner.top - outer.top,
      width: inner.width,
      height: inner.height,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    });
  }

  useEffect(() => {
    const img = imgRef.current;
    if (!img || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(img);
    return () => observer.disconnect();
  }, [resetKey]);

  return { frameRef, imgRef, box, measure };
}

function Marks({ picture }: { picture: FichePicture }) {
  return (
    <>
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
        {picture.marks.map((mark) => mark.rect ? (
          <rect
            key={`${mark.number}-rect`}
            x={mark.rect.x}
            y={mark.rect.y}
            width={mark.rect.w}
            height={mark.rect.h}
            fill="rgba(242,61,54,0.12)"
            stroke="#f23d36"
            strokeWidth={0.008}
          />
        ) : null)}
      </svg>
      {picture.marks.map((mark) => (
        <PlanNumberMark
          key={`${mark.number}-${mark.x}-${mark.y}`}
          number={mark.number}
          x={mark.x}
          y={mark.y}
          active={mark.active}
        />
      ))}
    </>
  );
}

function PlanColumn({
  title,
  testId,
  picture,
  empty,
  compact = false,
}: {
  title: string;
  testId: string;
  picture: FichePicture | null;
  empty: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const key = picture ? `${picture.documentId}:${picture.page}:${picture.clip.x}:${picture.clip.y}:${picture.clip.w}:${picture.clip.h}` : "";
  const frame = useImageFrame(key);
  useEffect(() => {
    setFailed(false);
  }, [key]);

  return (
    <div className={compact ? columnCompact : column} data-testid={testId} data-empty={picture && !failed ? "false" : "true"}>
      <h3 className={compact ? headingCompact : heading} title={title}>{title}</h3>
      {!picture || failed ? (
        <p className={compact ? emptyCompact : emptyBox}>{failed ? "De tekening kon niet worden getoond." : empty}</p>
      ) : (
        <div ref={frame.frameRef} className="relative max-w-full self-start">
          {/* The crop is a slice of the plan stored on the dossier. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={frame.imgRef}
            src={planSrc(picture)}
            alt={title}
            className={compact ? thumb : "block h-auto max-h-72 w-auto max-w-full rounded border bg-white"}
            onLoad={() => frame.measure()}
            onError={() => setFailed(true)}
          />
          {frame.box && (
            <div
              className="pointer-events-none absolute"
              style={{ left: frame.box.left, top: frame.box.top, width: frame.box.width, height: frame.box.height }}
            >
              <Marks picture={picture} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PhotoColumn({
  title,
  testId,
  photo,
  empty,
  compact = false,
}: {
  title: string;
  testId: string;
  photo: FichePhoto | null;
  empty: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [photo?.url]);

  return (
    <div className={compact ? columnCompact : column} data-testid={testId} data-empty={photo && !failed ? "false" : "true"}>
      <h3 className={compact ? headingCompact : heading} title={title}>{title}</h3>
      {!photo || failed ? (
        <p className={compact ? emptyCompact : emptyBox}>{empty}</p>
      ) : (
        <PhotoWithNumbers
          src={photo.url}
          alt={photo.name}
          maxHeightClass={compact ? "max-h-48" : "max-h-72"}
          badgeTestId="raamfiche-photo-number"
          preset="dossier"
          onError={() => setFailed(true)}
          marks={photo.marks.flatMap((mark) => {
            const number = mark.number.trim();
            if (!number) return [];
            return [{
              number,
              x: mark.labelX,
              y: mark.labelY,
              active: mark.active,
              points: mark.points,
              rect: mark.rect,
            }];
          })}
        />
      )}
    </div>
  );
}

function PositieKnipsel({ projectId, line, compact = false }: { projectId: string; line: StaatLijn; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!line.pdfId || !line.positionId) return null;
  return (
    <div className={compact ? columnCompact : column} data-testid="raam-knipsel" data-number={line.nummer}>
      <h3 className={compact ? headingCompact : heading} title="Foto of knipsel">Foto of knipsel</h3>
      {failed ? (
        <p className={compact ? "line-clamp-3 text-[10px] leading-tight text-muted-foreground" : "whitespace-pre-wrap text-[13px] text-muted-foreground"}>{line.tekst || "De tekening kon niet worden getoond."}</p>
      ) : (
        // The crop is the window drawing already on the won quote.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/crm/dossiers/${projectId}/quotes/${line.pdfId}/positions/${line.positionId}/image`}
          alt={line.titel || line.nummer}
          className={compact ? thumb : "block h-auto max-h-72 w-auto max-w-full rounded border bg-white"}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function FicheVelden({
  fiche,
  renovation,
  projectId,
  locked,
  compact = false,
}: {
  fiche: Raamfiche;
  renovation: boolean;
  projectId: string;
  locked: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={compact ? "contents" : `grid w-full grid-cols-1 gap-3 ${renovation ? "xl:grid-cols-4" : "xl:grid-cols-6"}`}
      data-testid="raamfiche-velden"
      data-compact={compact ? "true" : undefined}
    >
      {renovation ? (
        <>
          <PhotoColumn title="Foto calculatie" testId="raamfiche-calculatie" photo={fiche.calculatiePhoto} empty="Geen foto calculatie" compact={compact} />
          <PhotoColumn title="Foto projectleiding" testId="raamfiche-project" photo={fiche.projectPhoto} empty="Geen foto projectleiding" compact={compact} />
        </>
      ) : (
        <>
          <PlanColumn title="Situering op het grondplan" testId="raamfiche-situering" picture={fiche.situering} empty="Geen grondplan" compact={compact} />
          <PlanColumn title="Detail op het grondplan" testId="raamfiche-detail" picture={fiche.detail} empty="Geen detail" compact={compact} />
          <PlanColumn title="Gevel/snede" testId="raamfiche-facade" picture={fiche.facade} empty="Geen gevel of snede" compact={compact} />
          <PhotoColumn title="Werffoto met nummer" testId="raamfiche-photo" photo={fiche.photo} empty="Geen werffoto met dit nummer" compact={compact} />
        </>
      )}
      <NoteColumn fiche={fiche} projectId={projectId} locked={locked} compact={compact} />
    </div>
  );
}

function NoteColumn({
  fiche,
  projectId,
  locked,
  compact = false,
}: {
  fiche: Raamfiche;
  projectId: string;
  locked: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(fiche.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(fiche.note);
    setError(null);
  }, [fiche.id, fiche.note]);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await saveRaamficheNoteAction(projectId, { number: fiche.number, note: draft });
    setBusy(false);
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className={compact ? noteCompact : column} data-testid="raamfiche-note">
      <h3 className={compact ? headingCompact : heading}>Opmerking</h3>
      <textarea
        value={draft}
        maxLength={4000}
        disabled={locked || busy}
        data-testid="raamfiche-note-input"
        className={compact
          ? "h-8 min-h-8 w-full resize-y overflow-auto rounded border border-[hsl(215_16%_76%)] bg-transparent px-1.5 py-1 text-[12px] outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60"
          : "min-h-28 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 py-1 text-[13px] outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60"}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button
        type="button"
        disabled={locked || busy || draft === fiche.note}
        data-testid="raamfiche-save"
        className="h-7 self-start rounded-md bg-[hsl(var(--tilo-deep))] px-2 text-[12px] font-medium text-white disabled:opacity-50"
        onClick={() => void save()}
      >
        Bewaren
      </button>
      {error && <p className="text-[12px] text-destructive" role="alert">{error}</p>}
    </div>
  );
}

export function ChecklistNaPlaatsing({
  projectId,
  rows,
  locked,
  status,
}: {
  projectId: string;
  rows: PostInstallRow[];
  locked: boolean;
  status: RaamficheBoard["status"];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(rows);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedKey = rows.map((row) => `${row.number}\u0000${row.ok ? "1" : "0"}\u0000${row.notes}`).join("\n");
  useEffect(() => {
    setDraft(rows);
    setError(null);
    // savedKey is the checklist content. The rows array is rebuilt on each server render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await savePostInstallChecklistAction(projectId, draft);
    setBusy(false);
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  const dirty = draft.length !== rows.length || draft.some((row, index) => {
    const saved = rows[index];
    return !saved || saved.ok !== row.ok || saved.notes !== row.notes || saved.number !== row.number;
  });

  return (
    <section className="tilo-frame p-3" data-testid="checklist-na-plaatsing">
      <p className="text-[13px] text-muted-foreground">Vink per raam aan of het in orde is, en noteer een opmerking.</p>
      {rows.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted-foreground">
          {status === "missing-file"
            ? "Geen .tc-raam op het offertedossier."
            : status === "unreadable"
              ? "Het .tc-raam-bestand kon niet worden gelezen."
              : "Nog geen raamnummers op dit project."}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {draft.map((row, index) => (
            <li key={row.number} className="grid items-center gap-2 md:grid-cols-[7rem_4.5rem_1fr]" data-testid="checklist-row" data-number={row.number}>
              <span className="text-sm font-medium">{row.number}</span>
              <label className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={row.ok}
                  disabled={locked || busy}
                  data-testid="checklist-ok"
                  onChange={(event) => {
                    const ok = event.target.checked;
                    setDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ok } : item));
                  }}
                />
                OK
              </label>
              <input
                value={row.notes}
                maxLength={2000}
                disabled={locked || busy}
                placeholder="Opmerking"
                data-testid="checklist-note"
                className="h-8 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60"
                onChange={(event) => {
                  const notes = event.target.value;
                  setDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, notes } : item));
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <button
          type="button"
          disabled={locked || busy || !dirty}
          data-testid="checklist-save"
          className="mt-2 h-8 rounded-full bg-[hsl(var(--tilo-deep))] px-3 text-sm text-white disabled:opacity-50"
          onClick={() => void save()}
        >
          Bewaren
        </button>
      )}
      {error && <p className="mt-1 text-[12px] text-destructive" role="alert">{error}</p>}
    </section>
  );
}

function statusText(status: RaamficheBoard["status"], renovation: boolean): string | null {
  if (status === "missing-file") {
    return renovation ? "Geen genummerde werffoto's op dit dossier." : "Geen .tc-raam op het offertedossier.";
  }
  if (status === "unreadable") return "Het .tc-raam-bestand kon niet worden gelezen.";
  if (status === "empty") {
    return renovation ? "Geen raamnummers op de werffoto's." : "Geen raamnummers in het calculatieproject.";
  }
  return null;
}

export function Raamfiches({
  projectId,
  projectName = "",
  projectNumber = "",
  board,
  locked,
  vordering,
}: {
  projectId: string;
  projectName?: string;
  projectNumber?: string;
  board: RaamficheBoard;
  locked: boolean;
  vordering?: VorderingView;
}) {
  const [selected, setSelected] = useState(board.fiches[0]?.id ?? "");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const router = useRouter();
  const previewRun = useRef(0);
  const [checklist, setChecklist] = useState(board.checklist);
  const [checklistBusy, setChecklistBusy] = useState(false);
  const [checklistError, setChecklistError] = useState<string | null>(null);
  const checklistKey = board.checklist.map((row) => `${row.number}\u0000${row.ok ? "1" : "0"}\u0000${row.notes}`).join("\n");
  useEffect(() => {
    setChecklist(board.checklist);
    setChecklistError(null);
    // checklistKey is the saved checklist. The rows array is rebuilt on each server render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklistKey]);

  function zetChecklistRij(number: string, patch: Partial<Pick<PostInstallRow, "ok" | "notes">>) {
    setChecklist((current) => {
      const index = current.findIndex((itemRow) => itemRow.number.trim() === number);
      const base = index >= 0 ? current[index] : { number, ok: false, notes: "" };
      if (!base) return current;
      const updated = { ...base, ...patch, number: base.number };
      if (index < 0) return [...current, updated];
      return current.map((itemRow, itemIndex) => itemIndex === index ? updated : itemRow);
    });
  }

  async function saveChecklist() {
    setChecklistBusy(true);
    setChecklistError(null);
    const result = await savePostInstallChecklistAction(projectId, checklist);
    setChecklistBusy(false);
    if ("error" in result && result.error) {
      setChecklistError(result.error);
      return;
    }
    router.refresh();
  }

  const checklistDirty = checklist.length !== board.checklist.length || checklist.some((row, index) => {
    const saved = board.checklist[index];
    return !saved || saved.ok !== row.ok || saved.notes !== row.notes || saved.number !== row.number;
  });
  const fiche = board.fiches.find((item) => item.id === selected) ?? board.fiches[0] ?? null;
  const renovation = board.layout === "renovatie";
  const message = statusText(board.status, renovation);

  useEffect(() => {
    if (!previewUrl || !preparing) return;
    const timer = window.setTimeout(() => setPreparing(false), 2500);
    return () => window.clearTimeout(timer);
  }, [previewUrl, preparing]);

  function openPreview() {
    const run = previewRun.current + 1;
    previewRun.current = run;
    setPdfError(null);
    setPreviewBytes(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setPreparing(true);
    setPreviewOpen(true);
    void loadPreview(run);
  }

  async function loadPreview(run: number) {
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)));
    });
    if (previewRun.current !== run) return;
    const included = board.fiches.filter((item) => !item.ok);
    try {
      const pages = [];
      for (const item of included) {
        const pictures = [];
        const slots = renovation
          ? [
              { title: "Foto calculatie", photo: item.calculatiePhoto },
              { title: "Foto projectleiding", photo: item.projectPhoto },
            ]
          : [
              { title: "Situering", picture: item.situering },
              { title: "Detail", picture: item.detail },
              { title: "Gevel/snede", picture: item.facade },
              { title: "Werffoto", photo: item.photo },
            ];
        for (const slot of slots) {
          if ("photo" in slot && slot.photo) {
            const rendered = await markedPhoto(slot.photo);
            if (rendered) pictures.push({ title: slot.title, ...rendered });
          }
          if ("picture" in slot && slot.picture) {
            const rendered = await markedPlan(slot.picture);
            if (rendered) pictures.push({ title: slot.title, ...rendered });
          }
        }
        pages.push({ number: item.number, place: item.place, note: item.note, pictures, ok: false });
      }
      const fichePdf = pages.length
        ? await buildRaamfichePdf({
          projectLabel: [projectNumber, projectName].filter(Boolean).join(" · "),
          pages,
          checklist: [],
        })
        : null;
      if (previewRun.current !== run) return;
      let binary = "";
      if (fichePdf) {
        for (let index = 0; index < fichePdf.length; index += 1) binary += String.fromCharCode(fichePdf[index] ?? 0);
      }
      const result = await previewWerfficheAction(projectId, { payload: binary ? btoa(binary) : "" });
      if (previewRun.current !== run) return;
      if ("error" in result && result.error) {
        setPdfError(result.error);
        setPreparing(false);
        return;
      }
      if (!("pdf" in result) || !result.pdf) {
        setPdfError("De werffiche kon niet worden gemaakt.");
        setPreparing(false);
        return;
      }
      const raw = Uint8Array.from(atob(result.pdf), (char) => char.charCodeAt(0));
      if (previewRun.current !== run) return;
      setPreviewBytes(raw);
      setPreviewUrl(URL.createObjectURL(new Blob([raw], { type: "application/pdf" })));
    } catch {
      if (previewRun.current !== run) return;
      setPdfError("De PDF-preview kon niet worden gemaakt.");
      setPreparing(false);
    }
  }

  async function savePdf() {
    if (!previewBytes) return;
    setPdfBusy(true);
    setPdfError(null);
    let binary = "";
    for (let index = 0; index < previewBytes.length; index += 1) binary += String.fromCharCode(previewBytes[index] ?? 0);
    const result = await saveRaamfichePdfAction(projectId, { payload: btoa(binary) });
    setPdfBusy(false);
    if ("error" in result && result.error) {
      setPdfError(result.error);
      return;
    }
    router.refresh();
  }

  function closePreview() {
    previewRun.current += 1;
    setPreparing(false);
    setPreviewOpen(false);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setPreviewBytes(null);
  }

  return (
    <section className="tilo-frame p-3" data-testid="raamfiches" data-status={board.status} data-layout={board.layout}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="raamfiche-pdf"
          disabled={preparing}
          aria-busy={preparing}
          className="inline-flex h-8 items-center gap-2 rounded-full border border-border px-3 text-sm disabled:opacity-60"
          onClick={openPreview}
        >
          {preparing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {preparing ? "Werffiche wordt gemaakt…" : "Eerst de PDF bekijken"}
        </button>
      </div>
      {vordering ? (
        <VorderingWerkblad
          view={vordering}
          kleinFiguur
          samen={({ lijn, contract, leeg, meerwerk, voet }) => {
            const numbers = ramenNummers(board.fiches, checklist, contract);
            const ficheLabel = "Raamfiches";
            const checkLabel = "Checklist na plaatsing";
            const vordLabel = "Vordering";
            return (
              <div className="space-y-0 overflow-x-auto" data-testid="ramen-samen">
                {numbers.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground" data-testid="raamfiches-empty">{message ?? "Nog geen raamnummers op dit project."}</p>
                ) : numbers.map((number) => {
                  const item = board.fiches.find((fiche) => fiche.number.trim() === number) ?? null;
                  const row = checklist.find((itemRow) => itemRow.number.trim() === number) ?? null;
                  const shown = row ?? { number, ok: false, notes: "" };
                  const lines = contract.filter((line) => line.nummer.trim() === number);
                  const knipsels = lines.filter((line) => line.pdfId && line.positionId);
                  return (
                    <article key={number} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-[hsl(215_14%_88%)] py-1 xl:flex-nowrap" data-testid="raam-lijn" data-number={number}>
                      <h3 className="w-12 shrink-0 text-sm font-medium">{number}</h3>
                      <div className="contents" data-part="fiche">
                        <span className="sr-only">{ficheLabel}</span>
                        {item ? <FicheVelden fiche={item} renovation={renovation} projectId={projectId} locked={locked} compact /> : null}
                        {knipsels.map((line) => <PositieKnipsel key={line.key} projectId={projectId} line={line} compact />)}
                        {!item && knipsels.length === 0 ? <p className="text-[13px] text-muted-foreground">—</p> : null}
                      </div>
                      <div className="flex min-w-[9rem] max-w-full shrink flex-wrap items-center gap-1.5 xl:w-48 xl:flex-nowrap" data-part="checklist" data-testid="checklist-row" data-number={number}>
                        <span className="sr-only">{checkLabel}</span>
                        <label className="flex items-center gap-1.5 text-sm">
                          <input
                            type="checkbox"
                            checked={shown.ok}
                            disabled={locked || checklistBusy}
                            data-testid="checklist-ok"
                            onChange={(event) => zetChecklistRij(number, { ok: event.target.checked })}
                          />
                          OK
                        </label>
                        <input
                          value={shown.notes}
                          maxLength={2000}
                          disabled={locked || checklistBusy}
                          placeholder="Opmerking"
                          data-testid="checklist-note"
                          className="h-8 min-w-[7rem] flex-1 rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60"
                          onChange={(event) => zetChecklistRij(number, { notes: event.target.value })}
                        />
                      </div>
                      <div className="w-max max-w-full shrink-0" data-part="vordering">
                        <span className="sr-only">{vordLabel}</span>
                        {lines.length > 0 ? <div className="space-y-1">{lines.map(lijn)}</div> : <p className="text-[13px] text-muted-foreground">—</p>}
                      </div>
                    </article>
                  );
                })}
                {numbers.length > 0 && (
                  <button
                    type="button"
                    disabled={locked || checklistBusy || !checklistDirty}
                    data-testid="checklist-save"
                    className="h-8 rounded-full bg-[hsl(var(--tilo-deep))] px-3 text-sm text-white disabled:opacity-50"
                    onClick={() => void saveChecklist()}
                  >
                    Bewaren
                  </button>
                )}
                {checklistError && <p className="text-[12px] text-destructive" role="alert">{checklistError}</p>}
                {leeg}
                {meerwerk}
                {voet}
              </div>
            );
          }}
        />
      ) : message || !fiche ? (
        <p className="text-[13px] text-muted-foreground" data-testid="raamfiches-empty">{message}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          <div className={column} data-testid="raamfiche-overview">
            <h3 className={heading}>Raamoverzicht</h3>
            <ul className="max-h-80 space-y-0.5 overflow-auto text-[13px]">
              {board.fiches.map((item) => {
                const current = item.id === fiche.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-testid="raamfiche-overview-item"
                      data-number={item.number}
                      aria-pressed={current}
                      data-ok={item.ok ? "true" : "false"}
                      className={`flex w-full items-center gap-1 rounded px-1.5 py-1 text-left ${current ? "bg-[hsl(var(--tilo-wash))]" : "hover:bg-[hsl(var(--accent))]"}`}
                      onClick={() => setSelected(item.id)}
                    >
                      <span>{item.number} — {item.place}</span>
                      {item.ok ? <span className="font-bold text-green-600" data-testid="raamfiche-ok" aria-label="OK">✓</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="min-w-0">
            <FicheVelden fiche={fiche} renovation={renovation} projectId={projectId} locked={locked} />
          </div>
        </div>
      )}
      <Dialog open={previewOpen} onOpenChange={(open) => { if (!open) closePreview(); }}>
        <DialogContent className="flex h-[min(92vh,860px)] w-[min(64rem,calc(100vw-1.5rem))] max-w-none flex-col gap-3 overflow-hidden" data-testid="raamfiche-preview" data-preparing={preparing ? "true" : "false"}>
          <DialogHeader>
            <DialogTitle className="pr-8 text-base">{preparing ? "Werffiche wordt gemaakt" : "Voorbeeld van de werffiche"}</DialogTitle>
            <DialogDescription>
              {preparing
                ? "Even geduld. De foto's en bijlagen worden samengevoegd."
                : "Bekijk de werffiche. Opslaan maakt een nieuw bestand en laat de vorige staan."}
            </DialogDescription>
          </DialogHeader>
          <div className="relative min-h-0 w-full flex-1">
            {previewUrl ? (
              <iframe
                title="Voorbeeld van de werffiche"
                src={previewUrl}
                className="absolute inset-0 h-full w-full bg-white"
                onLoad={() => setPreparing(false)}
              />
            ) : null}
            {preparing ? (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background" data-testid="raamfiche-pdf-loading" role="status">
                <Loader2 className="size-8 animate-spin text-[hsl(var(--tilo))]" aria-hidden />
                <p className="text-sm font-medium">De werffiche wordt gemaakt…</p>
                <p className="max-w-sm text-center text-[13px] text-muted-foreground">Even geduld. De foto&apos;s en bijlagen worden samengevoegd.</p>
              </div>
            ) : null}
          </div>
          {pdfError ? <p className="text-sm text-destructive" role="alert">{pdfError}</p> : null}
          {!preparing ? <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="raamfiche-pdf-save"
              disabled={locked || pdfBusy || !previewBytes}
              className="inline-flex h-9 items-center rounded-full bg-[hsl(var(--tilo-deep))] px-4 text-sm text-white disabled:opacity-60"
              onClick={() => void savePdf()}
            >
              Zet de werffiche bij het project
            </button>
            <button type="button" className="inline-flex h-9 items-center rounded-full border border-border px-4 text-sm" onClick={closePreview}>
              Sluiten
            </button>
          </div> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  const loaded = await new Promise<boolean>((resolve) => {
    image.onload = () => resolve(image.naturalWidth > 0);
    image.onerror = () => resolve(false);
    image.src = url;
  });
  return loaded ? image : null;
}

async function jpegOf(image: HTMLImageElement, draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void) {
  const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height);
  draw(ctx, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) return null;
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width, height };
}

function paintNumber(ctx: CanvasRenderingContext2D, number: string, x: number, y: number) {
  const radius = dossierPaintRadius(number);
  ctx.beginPath();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#f23d36";
  ctx.lineWidth = 1;
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f23d36";
  ctx.font = `bold ${Math.round(radius)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(number, x, y);
}

async function markedPhoto(photo: FichePhoto) {
  const image = await loadImage(photo.url);
  if (!image) return null;
  return jpegOf(image, (ctx, width, height) => {
    const sx = width / image.naturalWidth;
    const sy = height / image.naturalHeight;
    for (const mark of photo.marks) {
      ctx.beginPath();
      ctx.strokeStyle = "#f23d36";
      ctx.fillStyle = "rgba(242,61,54,0.12)";
      ctx.lineWidth = Math.max(2, width * 0.004);
      if (mark.points && mark.points.length >= 3) {
        mark.points.forEach((point, index) => {
          const x = point[0] * sx;
          const y = point[1] * sy;
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      } else if (mark.rect) {
        ctx.rect(mark.rect[0] * sx, mark.rect[1] * sy, (mark.rect[2] - mark.rect[0]) * sx, (mark.rect[3] - mark.rect[1]) * sy);
      }
      ctx.fill();
      ctx.stroke();
      paintNumber(ctx, mark.number, mark.labelX * sx, mark.labelY * sy);
    }
  });
}

async function markedPlan(picture: FichePicture) {
  const image = await loadImage(planSrc(picture));
  if (!image) return null;
  return jpegOf(image, (ctx, width, height) => {
    for (const mark of picture.marks) {
      if (mark.rect) {
        ctx.fillStyle = "rgba(242,61,54,0.12)";
        ctx.strokeStyle = "#f23d36";
        ctx.lineWidth = 2;
        ctx.strokeRect(mark.rect.x * width, mark.rect.y * height, mark.rect.w * width, mark.rect.h * height);
      }
      paintNumber(ctx, mark.number, mark.x * width, mark.y * height);
    }
  });
}
