"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { saveRaamficheNoteAction } from "@/actions/crm/projectleiding/raamfiches";
import type { FichePhoto, FichePicture, Raamfiche, RaamficheBoard } from "@/lib/projectleiding/raamfiches";

const column = "flex min-w-0 flex-col gap-1";
const heading = "text-[11px] font-medium text-muted-foreground";
const emptyBox = "flex min-h-24 items-center justify-center rounded-md border border-dashed border-[hsl(215_16%_76%)] px-2 py-3 text-center text-[11px] text-muted-foreground";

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
        <span
          key={`${mark.number}-${mark.x}-${mark.y}`}
          className={`pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#f23d36] bg-white text-[10px] font-bold text-[#f23d36] ${mark.active ? "ring-2 ring-[#f23d36]/40" : ""}`}
          style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%` }}
        >
          {mark.number}
        </span>
      ))}
    </>
  );
}

function PlanColumn({
  title,
  testId,
  picture,
  empty,
}: {
  title: string;
  testId: string;
  picture: FichePicture | null;
  empty: string;
}) {
  const [failed, setFailed] = useState(false);
  const key = picture ? `${picture.documentId}:${picture.page}:${picture.clip.x}:${picture.clip.y}:${picture.clip.w}:${picture.clip.h}` : "";
  useEffect(() => {
    setFailed(false);
  }, [key]);

  return (
    <div className={column} data-testid={testId} data-empty={picture && !failed ? "false" : "true"}>
      <h3 className={heading}>{title}</h3>
      {!picture || failed ? (
        <p className={emptyBox}>{failed ? "De tekening kon niet worden getoond." : empty}</p>
      ) : (
        <div className="relative inline-block max-w-full">
          {/* The crop is a slice of the plan stored on the dossier. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={planSrc(picture)}
            alt={title}
            className="block h-auto max-h-72 w-auto max-w-full rounded border bg-white"
            onError={() => setFailed(true)}
          />
          <Marks picture={picture} />
        </div>
      )}
    </div>
  );
}

function PhotoColumn({ photo }: { photo: FichePhoto | null }) {
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    setFailed(false);
    setSize(null);
  }, [photo?.documentId, photo?.number]);

  return (
    <div className={column} data-testid="raamfiche-photo" data-empty={photo && !failed ? "false" : "true"}>
      <h3 className={heading}>Werffoto met nummer</h3>
      {!photo || failed ? (
        <p className={emptyBox}>Geen werffoto met dit nummer</p>
      ) : (
        <div className="relative inline-block max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.url}
            alt={photo.name}
            className="block h-auto max-h-72 w-auto max-w-full rounded border bg-white"
            onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            onError={() => setFailed(true)}
          />
          {size && size.width > 0 && size.height > 0 && (
            <>
              <svg viewBox={`0 0 ${size.width} ${size.height}`} className="pointer-events-none absolute inset-0 h-full w-full">
                {photo.points && photo.points.length >= 3 ? (
                  <polygon
                    points={photo.points.map((point) => point.join(",")).join(" ")}
                    fill="rgba(242,61,54,0.12)"
                    stroke="#f23d36"
                    strokeWidth={Math.max(2, size.width * 0.004)}
                  />
                ) : photo.rect && (
                  <rect
                    x={photo.rect[0]}
                    y={photo.rect[1]}
                    width={photo.rect[2] - photo.rect[0]}
                    height={photo.rect[3] - photo.rect[1]}
                    fill="rgba(242,61,54,0.12)"
                    stroke="#f23d36"
                    strokeWidth={Math.max(2, size.width * 0.004)}
                  />
                )}
              </svg>
              <span
                className="pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#f23d36] bg-white text-[10px] font-bold text-[#f23d36]"
                style={{ left: `${(photo.labelX / size.width) * 100}%`, top: `${(photo.labelY / size.height) * 100}%` }}
              >
                {photo.number}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function NoteColumn({
  fiche,
  projectId,
  locked,
}: {
  fiche: Raamfiche;
  projectId: string;
  locked: boolean;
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
    <div className={column} data-testid="raamfiche-note">
      <h3 className={heading}>Opmerking</h3>
      <textarea
        value={draft}
        maxLength={4000}
        disabled={locked || busy}
        data-testid="raamfiche-note-input"
        className="min-h-28 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 py-1 text-[13px] outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60"
        onChange={(event) => setDraft(event.target.value)}
      />
      <button
        type="button"
        disabled={locked || busy || draft === fiche.note}
        data-testid="raamfiche-save"
        className="h-7 self-start rounded-md bg-[hsl(var(--tilo))] px-2 text-[12px] font-medium text-white disabled:opacity-50"
        onClick={() => void save()}
      >
        Bewaren
      </button>
      {error && <p className="text-[12px] text-destructive" role="alert">{error}</p>}
    </div>
  );
}

function statusText(status: RaamficheBoard["status"]): string | null {
  if (status === "missing-file") return "Geen .tc-raam op het offertedossier.";
  if (status === "unreadable") return "Het .tc-raam-bestand kon niet worden gelezen.";
  if (status === "empty") return "Geen raamnummers in het calculatieproject.";
  return null;
}

export function Raamfiches({
  projectId,
  board,
  locked,
}: {
  projectId: string;
  board: RaamficheBoard;
  locked: boolean;
}) {
  const [selected, setSelected] = useState(board.fiches[0]?.id ?? "");
  const fiche = board.fiches.find((item) => item.id === selected) ?? board.fiches[0] ?? null;
  const message = statusText(board.status);

  return (
    <section className="tilo-frame p-3" data-testid="raamfiches" data-status={board.status}>
      {message || !fiche ? (
        <p className="text-[13px] text-muted-foreground" data-testid="raamfiches-empty">{message}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-6">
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
                      className={`w-full rounded px-1.5 py-1 text-left ${current ? "bg-[hsl(183_40%_94%)]" : "hover:bg-[hsl(210_20%_96%)]"}`}
                      onClick={() => setSelected(item.id)}
                    >
                      {item.number} — {item.place}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <PlanColumn title="Situering op het grondplan" testId="raamfiche-situering" picture={fiche.situering} empty="Geen grondplan" />
          <PlanColumn title="Detail op het grondplan" testId="raamfiche-detail" picture={fiche.detail} empty="Geen detail" />
          <PlanColumn title="Gevel/snede" testId="raamfiche-facade" picture={fiche.facade} empty="Geen gevel of snede" />
          <PhotoColumn photo={fiche.photo} />
          <NoteColumn fiche={fiche} projectId={projectId} locked={locked} />
        </div>
      )}
    </section>
  );
}
