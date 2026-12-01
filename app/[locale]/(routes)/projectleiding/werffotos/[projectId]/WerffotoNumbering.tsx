"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { saveWerffotoNumberingAction } from "@/actions/crm/projectleiding/werffotos";
import {
  addOpening,
  applyNumber,
  checklistLines,
  clampZoom,
  displaySize,
  fitZoom,
  labelRadius,
  moveLabel,
  zoomPercent,
  ZOOM_STEP,
  type PhotoAnnotation,
  type PhotoPoint,
} from "@/lib/projectleiding/werffoto-numbering";

const INVALID_NUMBER = "Gebruik bijvoorbeeld 0.1, 0.2a, -1.3b of P0.1.";
const MARK_ON = "Klik de 4 hoeken van de opening aan, met de klok mee. Na 4 punten wordt de opening ingekleurd.";
const MARK_OFF = "Aanduidingsmodus gestopt.";
const NO_PHOTOS = "Geen foto's in Bestanden van dit project.";
const EMPTY_ANNOTATIONS: PhotoAnnotation[] = [];

const RED = "rgb(242, 61, 54)";
const RED_FILL = "rgba(242, 61, 54, 0.255)";
const LEADER = "rgb(190, 30, 45)";
const INK = "rgb(150, 0, 25)";

type Point = { x: number; y: number };

function text(value: string | null | undefined) {
  return value?.trim() ?? "";
}

function scaleOf(image: HTMLImageElement, zoom: number) {
  const size = displaySize(image.naturalWidth, image.naturalHeight, zoom);
  return {
    ...size,
    sx: size.width / Math.max(1, image.naturalWidth),
    sy: size.height / Math.max(1, image.naturalHeight),
  };
}

function screenPoint(event: React.PointerEvent<HTMLCanvasElement>): Point {
  const rect = event.currentTarget.getBoundingClientRect();
  const scaleX = event.currentTarget.width / Math.max(1, rect.width);
  const scaleY = event.currentTarget.height / Math.max(1, rect.height);
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

function openingRect(ann: PhotoAnnotation, sx: number, sy: number) {
  const points = ann.points ?? [];
  if (points.length >= 3) {
    const xs = points.map((point) => point[0] * sx);
    const ys = points.map((point) => point[1] * sy);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }
  const [x0, y0, x1, y1] = ann.rect;
  return { left: Math.min(x0, x1) * sx, top: Math.min(y0, y1) * sy, right: Math.max(x0, x1) * sx, bottom: Math.max(y0, y1) * sy };
}

function contains(rect: { left: number; top: number; right: number; bottom: number }, pos: Point) {
  return pos.x >= rect.left && pos.x <= rect.right && pos.y >= rect.top && pos.y <= rect.bottom;
}

function hitLabel(annotations: PhotoAnnotation[], pos: Point, sx: number, sy: number) {
  for (let index = annotations.length - 1; index >= 0; index -= 1) {
    const ann = annotations[index];
    const cx = ann.label_x * sx;
    const cy = ann.label_y * sy;
    const radius = labelRadius(ann.number) + 5;
    if ((cx - pos.x) ** 2 + (cy - pos.y) ** 2 <= radius ** 2) return index;
  }
  return null;
}

function nearestOnPolygon(points: Point[], pos: Point): Point {
  let best = points[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const denom = vx * vx + vy * vy;
    const t = denom <= 1e-9 ? 0 : Math.max(0, Math.min(1, ((pos.x - a.x) * vx + (pos.y - a.y) * vy) / denom));
    const candidate = { x: a.x + t * vx, y: a.y + t * vy };
    const dist = (candidate.x - pos.x) ** 2 + (candidate.y - pos.y) ** 2;
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

function drawPhoto(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  zoom: number,
  annotations: PhotoAnnotation[],
  polygon: PhotoPoint[],
  hover: PhotoPoint | null,
  dragging: number | null,
) {
  const { width, height, sx, sy } = scaleOf(image, zoom);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  annotations.forEach((ann, index) => {
    const center = { x: ann.label_x * sx, y: ann.label_y * sy };
    ctx.lineWidth = index === dragging ? 2 : 1.6;
    ctx.strokeStyle = RED;
    ctx.fillStyle = RED_FILL;
    const points = (ann.points ?? []).map((point) => ({ x: point[0] * sx, y: point[1] * sy }));
    ctx.beginPath();
    if (points.length >= 3) {
      ctx.moveTo(points[0].x, points[0].y);
      points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.closePath();
    } else {
      const rect = openingRect(ann, sx, sy);
      ctx.rect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    }
    ctx.fill();
    ctx.stroke();
    if (!ann.label_centered) {
      const anchor = points.length >= 3
        ? nearestOnPolygon(points, center)
        : (() => {
            const rect = openingRect(ann, sx, sy);
            return {
              x: Math.min(Math.max(center.x, rect.left), rect.right),
              y: Math.min(Math.max(center.y, rect.top), rect.bottom),
            };
          })();
      ctx.beginPath();
      ctx.strokeStyle = LEADER;
      ctx.lineWidth = 1.4;
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(center.x, center.y);
      ctx.stroke();
    }
    const radius = labelRadius(ann.number);
    ctx.beginPath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = `bold ${Math.max(9, Math.min(12, Math.trunc(radius * 0.78)))}px "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ann.number, center.x, center.y);
  });
  const preview = hover ? [...polygon, hover] : polygon;
  if (preview.length > 0) {
    ctx.beginPath();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = RED;
    ctx.fillStyle = "rgba(242, 61, 54, 0.216)";
    ctx.lineWidth = 2;
    preview.forEach((point, index) => {
      const x = point[0] * sx;
      const y = point[1] * sy;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (preview.length >= 3) ctx.closePath();
    if (preview.length >= 3) ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    polygon.forEach((point) => {
      ctx.beginPath();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = RED;
      ctx.arc(point[0] * sx, point[1] * sy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }
}

type WerffotoScreen = {
  id: string;
  projectNumber: string;
  dossierNumber: string | null;
  name: string | null;
  customer: string | null;
  floorCode: string;
  nextNumber: string;
  photos: { documentId: string; name: string; url: string; annotations: PhotoAnnotation[] }[];
  expectedNumbers: string[];
};

export function WerffotoNumbering({ workspace }: { workspace: WerffotoScreen }) {
  const [photos, setPhotos] = useState(workspace.photos);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [floorCode, setFloorCode] = useState(workspace.floorCode || "0");
  const [nextNumberText, setNextNumberText] = useState(workspace.nextNumber || "0.1");
  const [markMode, setMarkMode] = useState(workspace.photos.length > 0);
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<number | null>(
    workspace.photos[0]?.annotations.length ? workspace.photos[0].annotations.length - 1 : null,
  );
  const [numberDraft, setNumberDraft] = useState(workspace.photos[0]?.annotations.at(-1)?.number ?? "");
  const [polygon, setPolygon] = useState<PhotoPoint[]>([]);
  const [hover, setHover] = useState<PhotoPoint | null>(null);
  const [loaded, setLoaded] = useState<{ id: string; image: HTMLImageElement } | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [status, setStatus] = useState(workspace.photos.length > 0 ? MARK_ON : NO_PHOTOS);
  const [notice, setNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ index: number; lastX: number; lastY: number; moved: boolean } | null>(null);

  const photo = photos[photoIndex] ?? null;
  const annotations = photo?.annotations ?? EMPTY_ANNOTATIONS;
  const photoId = photo?.documentId ?? "";
  const photoUrl = photo?.url ?? "";
  const photoName = photo?.name ?? "";
  const image = loaded?.id === photoId ? loaded.image : null;
  const loadError = failedId === photoId ? photoName : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    drawPhoto(canvas, image, zoom, annotations, polygon, hover, dragging);
  }, [annotations, dragging, hover, image, polygon, zoom]);

  function choosePhoto(index: number) {
    setPhotoIndex(index);
    setPolygon([]);
    setHover(null);
    const next = photos[index];
    const row = next && next.annotations.length > 0 ? next.annotations.length - 1 : null;
    setSelected(row);
    setNumberDraft(row == null || !next ? "" : next.annotations[row].number);
  }

  function updateCurrent(nextAnnotations: PhotoAnnotation[], selectRow: number | null) {
    setPhotos((current) => current.map((item, index) => (
      index === photoIndex ? { ...item, annotations: nextAnnotations } : item
    )));
    setSelected(selectRow);
    setNumberDraft(selectRow == null ? "" : nextAnnotations[selectRow]?.number ?? "");
    setDirty(true);
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || !image || !photo) return;
    const pos = screenPoint(event);
    const { sx, sy } = scaleOf(image, zoom);
    if (markMode) {
      const point: PhotoPoint = [pos.x / sx, pos.y / sy];
      const next = [...polygon, point];
      if (next.length < 4) {
        setPolygon(next);
        return;
      }
      setPolygon([]);
      setHover(null);
      const added = addOpening({
        number: nextNumberText,
        floor: floorCode,
        width: image.naturalWidth,
        height: image.naturalHeight,
        points: next.slice(0, 4),
      });
      if (!added.ok) {
        setNotice(INVALID_NUMBER);
        return;
      }
      const nextAnnotations = [...annotations, added.annotation];
      updateCurrent(nextAnnotations, nextAnnotations.length - 1);
      setNextNumberText(added.nextNumber);
      setNotice(null);
      setStatus(`Raam ${added.annotation.number} toegevoegd en opening ingekleurd op ${photo.name}.`);
      return;
    }
    const labelHit = hitLabel(annotations, pos, sx, sy);
    if (labelHit != null) {
      dragRef.current = { index: labelHit, lastX: pos.x, lastY: pos.y, moved: false };
      setDragging(labelHit);
      setSelected(labelHit);
      setNumberDraft(annotations[labelHit].number);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    for (let index = annotations.length - 1; index >= 0; index -= 1) {
      if (contains(openingRect(annotations[index], sx, sy), pos)) {
        setSelected(index);
        setNumberDraft(annotations[index].number);
        return;
      }
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!image) return;
    const pos = screenPoint(event);
    const { sx, sy } = scaleOf(image, zoom);
    if (markMode) {
      setHover([pos.x / sx, pos.y / sy]);
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (pos.x - drag.lastX) / Math.max(sx, 0.0001);
    const dy = (pos.y - drag.lastY) / Math.max(sy, 0.0001);
    drag.lastX = pos.x;
    drag.lastY = pos.y;
    drag.moved = drag.moved || Math.abs(dx) + Math.abs(dy) > 0.3;
    setPhotos((current) => current.map((item, index) => {
      if (index !== photoIndex) return item;
      return {
        ...item,
        annotations: item.annotations.map((ann, annIndex) => (
          annIndex === drag.index ? moveLabel(ann, dx, dy, image.naturalWidth, image.naturalHeight) : ann
        )),
      };
    }));
    setDirty(true);
  }

  function onPointerUp() {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(null);
    if (drag?.moved && photo) {
      const number = photo.annotations[drag.index]?.number;
      if (number) setStatus(`Nummer ${number} verplaatst.`);
    }
  }

  function toggleMark() {
    const next = !markMode;
    setMarkMode(next);
    setPolygon([]);
    setHover(null);
    setStatus(next ? MARK_ON : MARK_OFF);
  }

  function applySelected() {
    if (!photo || selected == null || selected < 0 || selected >= photo.annotations.length) {
      setNotice("Selecteer eerst een aangeduid raam op de foto.");
      return;
    }
    const applied = applyNumber(numberDraft);
    if (!applied.ok) {
      setNotice(INVALID_NUMBER);
      return;
    }
    const nextAnnotations = photo.annotations.map((ann, index) => (
      index === selected ? { ...ann, number: applied.number } : ann
    ));
    updateCurrent(nextAnnotations, selected);
    setNotice(null);
    setStatus(`Raamnummer gewijzigd naar ${applied.number}; andere nummers zijn niet gewijzigd.`);
  }

  function removeSelected() {
    if (!photo || selected == null || selected < 0 || selected >= photo.annotations.length) return;
    const removed = photo.annotations[selected];
    const nextAnnotations = photo.annotations.filter((_, index) => index !== selected);
    const nextRow = nextAnnotations.length === 0 ? null : Math.max(0, selected - 1);
    updateCurrent(nextAnnotations, nextRow);
    setStatus(`Raam ${removed.number} verwijderd.`);
  }

  function undoLast() {
    if (!photo || photo.annotations.length === 0) return;
    const removed = photo.annotations[photo.annotations.length - 1];
    const nextAnnotations = photo.annotations.slice(0, -1);
    updateCurrent(nextAnnotations, nextAnnotations.length ? nextAnnotations.length - 1 : null);
    setStatus(`Laatste raam ${removed.number} ongedaan gemaakt.`);
  }

  async function save() {
    setPending(true);
    const result = await saveWerffotoNumberingAction(workspace.id, {
      floorCode,
      nextNumber: nextNumberText,
      photos: photos.map((item) => ({ documentId: item.documentId, annotations: item.annotations })),
    });
    setPending(false);
    if ("error" in result && result.error) {
      setNotice(result.error);
      return;
    }
    setDirty(false);
    setNotice(null);
    setStatus("Raamnummering opgeslagen. De foto's blijven de Bestanden van dit project.");
  }

  const title = !photo
    ? NO_PHOTOS
    : loadError
      ? `Kon de foto niet laden: ${photo.name}`
      : image
        ? `${photo.name}  ·  ${image.naturalWidth} × ${image.naturalHeight} px`
        : photo.name;
  const lines = checklistLines(workspace.expectedNumbers, photos);

  return (
    <div className="space-y-3" data-testid="werffoto-numbering">
      <header className="tilo-frame">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <h1 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-base font-medium md:text-sm">
            <span aria-hidden className="h-3 w-[3px] self-center rounded-full bg-[hsl(var(--tilo))]" />
            <span>{"Werffoto's nummeren"}</span>
            <Link className="tabular-nums font-semibold underline-offset-4 hover:underline" href={`/projectleiding/projecten/${workspace.id}`}>
              {workspace.projectNumber}
            </Link>
            {workspace.dossierNumber && <span className="font-normal text-muted-foreground">{workspace.dossierNumber}</span>}
            {text(workspace.customer) && <span className="font-normal">{workspace.customer}</span>}
          </h1>
          <Link href="/projectleiding/werffotos" className="ml-auto text-sm underline-offset-4 hover:underline">
            Ander project
          </Link>
        </div>
        {text(workspace.name) && (
          <p className="border-t border-[hsl(215_14%_84%)] px-3 py-2 text-base md:text-[13px]">{workspace.name}</p>
        )}
      </header>

      <div className="tilo-frame flex flex-wrap items-center gap-2 px-3 py-2">
        <button
          type="button"
          data-testid="werffoto-save"
          disabled={pending}
          onClick={() => void save()}
          className="inline-flex h-9 items-center rounded-full bg-[hsl(var(--tilo))] px-4 text-sm text-[hsl(190_28%_14%)] disabled:opacity-60"
        >
          Opslaan
        </button>
        <span className="text-sm text-muted-foreground" data-testid="werffoto-dirty">
          {dirty ? "niet opgeslagen" : "Raamnummering"}
        </span>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
        <section className="tilo-frame flex min-h-64 flex-col p-3">
          <h2 className="mb-2 text-sm font-medium">{"Foto's in dit project"}</h2>
          {photos.length === 0 ? (
            <p className="text-sm text-muted-foreground">{NO_PHOTOS}</p>
          ) : (
            <ul className="tilo-rows text-sm" data-testid="werffoto-photos">
              {photos.map((item, index) => (
                <li key={item.documentId}>
                  <button
                    type="button"
                    className={`w-full break-all py-1.5 text-left underline-offset-2 hover:underline ${index === photoIndex ? "font-medium" : ""}`}
                    aria-current={index === photoIndex ? "true" : undefined}
                    onClick={() => choosePhoto(index)}
                  >
                    {item.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tilo-frame flex min-w-0 flex-col p-3">
          <h2 className="text-sm font-medium" data-testid="werffoto-title">{title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span>Fotozoom</span>
            <button type="button" className="rounded-full border border-border px-3 py-1" onClick={() => setZoom((value) => clampZoom(value / ZOOM_STEP))}>− Uitzoomen</button>
            <span className="min-w-12 text-center tabular-nums" data-testid="werffoto-zoom">{zoomPercent(zoom)}%</span>
            <button type="button" className="rounded-full border border-border px-3 py-1" onClick={() => setZoom((value) => clampZoom(value * ZOOM_STEP))}>+ Inzoomen</button>
            <button
              type="button"
              className="rounded-full border border-border px-3 py-1"
              onClick={() => {
                const viewport = scrollRef.current;
                if (!viewport || !image) return;
                setZoom(fitZoom(viewport.clientWidth, viewport.clientHeight, image.naturalWidth, image.naturalHeight));
              }}
            >
              Passend maken
            </button>
          </div>
          <div ref={scrollRef} className="mt-2 h-[68vh] min-h-80 overflow-auto bg-white">
            {photo ? (
              <div className="relative inline-block">
                {/* The number sits on the original pixels, so the photo is not resized by the image optimizer. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoUrl}
                  alt={photoName}
                  className={image ? "block max-w-none" : "hidden"}
                  style={image ? { width: displaySize(image.naturalWidth, image.naturalHeight, zoom).width, height: displaySize(image.naturalWidth, image.naturalHeight, zoom).height } : undefined}
                  onLoad={(event) => {
                    const next = event.currentTarget;
                    setLoaded({ id: photoId, image: next });
                    setFailedId((current) => (current === photoId ? null : current));
                    const viewport = scrollRef.current;
                    if (viewport) setZoom(fitZoom(viewport.clientWidth, viewport.clientHeight, next.naturalWidth, next.naturalHeight));
                  }}
                  onError={() => {
                    setFailedId(photoId);
                    setNotice(`Kon de foto niet laden:\n${photoName}`);
                  }}
                />
                {image && (
                  <canvas
                    ref={canvasRef}
                    data-testid="werffoto-canvas"
                    className={`absolute left-0 top-0 ${markMode ? "cursor-crosshair" : "cursor-default"}`}
                    style={{
                      width: displaySize(image.naturalWidth, image.naturalHeight, zoom).width,
                      height: displaySize(image.naturalWidth, image.naturalHeight, zoom).height,
                    }}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                  />
                )}
                {!image && !loadError && <p className="p-4 text-sm text-muted-foreground">Foto laden…</p>}
              </div>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">{NO_PHOTOS}</p>
            )}
          </div>
        </section>

        <section className="tilo-frame space-y-3 p-3">
          <div>
            <h2 className="text-sm font-medium">Raamopeningen nummeren</h2>
            <label className="mt-2 block text-sm text-muted-foreground" htmlFor="werffoto-floor">Verdieping / code:</label>
            <input
              id="werffoto-floor"
              data-testid="werffoto-floor"
              value={floorCode}
              onChange={(event) => {
                setFloorCode(event.target.value);
                setDirty(true);
              }}
              className="mt-1 h-9 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))]"
            />
            <label className="mt-2 block text-sm text-muted-foreground" htmlFor="werffoto-next">Volgend raamnummer:</label>
            <input
              id="werffoto-next"
              data-testid="werffoto-next"
              value={nextNumberText}
              placeholder="Bijv. P0.1, 0.2a of -1.3"
              onChange={(event) => {
                setNextNumberText(event.target.value);
                setDirty(true);
              }}
              className="mt-1 h-9 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))]"
            />
            <label className="mt-2 block text-sm text-muted-foreground" htmlFor="werffoto-shape">Opening afbakenen:</label>
            <select id="werffoto-shape" disabled value="polygon" className="mt-1 h-9 w-full rounded-md border border-border bg-transparent px-2 text-sm">
              <option value="polygon">4 hoekpunten — nauwkeurig</option>
            </select>
            <button
              type="button"
              data-testid="werffoto-mark"
              aria-pressed={markMode}
              onClick={toggleMark}
              className={`mt-2 inline-flex h-9 w-full items-center justify-center rounded-full px-3 text-sm ${markMode ? "bg-[hsl(var(--tilo))] text-[hsl(190_28%_14%)]" : "border border-border"}`}
            >
              {markMode ? "Stop opening aanduiden" : "Start opening aanduiden (4 punten)"}
            </button>
            <p className="mt-2 text-sm text-muted-foreground">
              Klik de vier hoekpunten van de raamopening aan, met de klok mee. Na het vierde punt wordt de opening ingekleurd en kun je het raamnummer bevestigen.
            </p>
          </div>

          <div>
            <h2 className="text-sm font-medium">Aangeduide ramen op deze foto</h2>
            <ul className="tilo-rows mt-1 text-sm" data-testid="werffoto-markers">
              {annotations.map((ann, index) => (
                <li key={`${ann.number}-${index}`}>
                  <button
                    type="button"
                    className={`w-full py-1 text-left ${index === selected ? "font-medium" : ""}`}
                    onClick={() => {
                      setSelected(index);
                      setNumberDraft(ann.number);
                    }}
                  >
                    {ann.number} — opening op foto
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-medium" title="Raamnummers uit Calculatie. Een vinkje betekent dat het nummer op minstens één werffoto is aangeduid.">
              Checklist raamnummers uit Calculatie
            </h2>
            <ul className="mt-1 space-y-1 text-sm" data-testid="werffoto-checklist">
              {lines.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>

          <div>
            <label className="block text-sm text-muted-foreground" htmlFor="werffoto-selected">Geselecteerd nummer aanpassen</label>
            <input
              id="werffoto-selected"
              value={numberDraft}
              placeholder="Bijv. P0.1, 0.2a of -1.3"
              onChange={(event) => setNumberDraft(event.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))]"
            />
            <button type="button" className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-full border border-border px-3 text-sm" onClick={applySelected}>
              Alleen dit raamnummer toepassen
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" className="inline-flex h-9 items-center justify-center rounded-full border border-border px-2 text-sm" onClick={undoLast}>Laatste ongedaan</button>
              <button type="button" className="inline-flex h-9 items-center justify-center rounded-full border border-border px-2 text-sm" onClick={removeSelected}>Geselecteerde verwijderen</button>
            </div>
          </div>
        </section>
      </div>

      {notice && (
        <p className="whitespace-pre-wrap text-sm text-destructive" role="alert" data-testid="werffoto-notice">{notice}</p>
      )}
      <p className="text-sm text-muted-foreground" data-testid="werffoto-status">{status}</p>
    </div>
  );
}
