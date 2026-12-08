"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { clipViewRect, localPointInClip, pagePointInClip } from "@/lib/raamstudio/plan-edit";
import { paneSheetSize } from "@/lib/raamstudio/pane-sheet";
import { bucketPlanPixels, planViewPixels } from "@/lib/raamstudio/plan-pixels";
import { RAAMINFO_COLORS, type NormRect } from "@/lib/raamstudio/workspace-model";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const FRAME_PAD = 16;

function clampZoom(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

export type ClipView = {
  index: number;
  name: string;
  kind: string;
  planId: string;
  planName?: string;
  page: number;
  rect: NormRect;
};

export type ClipNumber = {
  id: string;
  label: string;
  planName: string;
  page: number;
  x: number;
  y: number;
};

export type ClipMeasure = {
  number: string;
  width: string;
  height: string;
  widthDx?: number;
  widthDy?: number;
  heightDx?: number;
  heightDy?: number;
};

/** x and y are fractions of the PDF page, the same plane as a facade number. */
export type ClipSill = {
  id: string;
  clipIndex: number;
  text: string;
  category?: string;
  x: number;
  y: number;
};

export function ClipBoard({
  clips,
  planNames,
  numbers,
  onPlace,
  onMove,
  onRemove,
  measures,
  onEditMeasure,
  onMoveMeasure,
  sills,
  onPlaceSill,
  onMoveSill,
  fitFrames = false,
  paneFit = false,
  notice,
  fromFile = false,
  emptyText = "Duid eerst in stap 1 een gevel, snede of grondplan aan. Die knipsels komen hier.",
  testId = "raamstudio-clip-board",
}: {
  clips: ClipView[];
  planNames: string[];
  numbers: ClipNumber[];
  onPlace?: (index: number, localX: number, localY: number) => void;
  onMove?: (id: string, x: number, y: number) => void;
  onRemove?: (id: string) => void;
  measures?: ClipMeasure[];
  onEditMeasure?: (number: string, orientation: "width" | "height", value: string) => void;
  onMoveMeasure?: (number: string, orientation: "width" | "height", dx: number, dy: number) => void;
  sills?: ClipSill[];
  onPlaceSill?: (index: number, x: number, y: number) => void;
  onMoveSill?: (id: string, x: number, y: number) => void;
  fitFrames?: boolean;
  /** Each plan fills the pane from the start. Zoom stays available. */
  paneFit?: boolean;
  notice?: string;
  fromFile?: boolean;
  emptyText?: string;
  testId?: string;
}) {
  if (!clips.length) {
    return (
      <p className="p-6 text-sm text-muted-foreground" data-testid="raamstudio-clips-empty">
        {emptyText}
      </p>
    );
  }
  return (
    <div className={paneFit ? "flex h-full min-h-0 w-full flex-1 basis-0 snap-y snap-mandatory flex-col gap-3 overflow-auto p-3" : fitFrames ? "flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3" : "min-h-0 flex-1 space-y-3 overflow-auto p-3"} data-testid={testId} data-fit={paneFit ? "pane" : fitFrames ? "true" : "false"} data-from-file={fromFile ? "true" : "false"}>
      {notice ? <p className="shrink-0 text-xs text-muted-foreground" data-testid="raamstudio-plan-fallback">{notice}</p> : null}
      {clips.map((clip) => (
        <ClipCard
          key={`${clip.planId}-${clip.page}-${clip.index}`}
          clip={clip}
          planName={clip.planName || planNames[clip.index] || ""}
          numbers={numbers}
          measures={measures}
          onEditMeasure={onEditMeasure}
          onMoveMeasure={onMoveMeasure}
          sills={sills}
          onPlaceSill={onPlaceSill}
          onMoveSill={onMoveSill}
          fill={fitFrames}
          pane={paneFit}
          onPlace={onPlace}
          onMove={onMove}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}

function ClipCard({
  clip,
  planName,
  numbers,
  measures,
  onEditMeasure,
  onMoveMeasure,
  sills,
  onPlaceSill,
  onMoveSill,
  fill = false,
  pane = false,
  onPlace,
  onMove,
  onRemove,
}: {
  clip: ClipView;
  planName: string;
  numbers: ClipNumber[];
  measures?: ClipMeasure[];
  onEditMeasure?: (number: string, orientation: "width" | "height", value: string) => void;
  onMoveMeasure?: (number: string, orientation: "width" | "height", dx: number, dy: number) => void;
  sills?: ClipSill[];
  onPlaceSill?: (index: number, x: number, y: number) => void;
  onMoveSill?: (id: string, x: number, y: number) => void;
  fill?: boolean;
  pane?: boolean;
  onPlace?: (index: number, localX: number, localY: number) => void;
  onMove?: (id: string, x: number, y: number) => void;
  onRemove?: (id: string) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [frameWidth, setFrameWidth] = useState(0);
  const [frameHeightPx, setFrameHeightPx] = useState(0);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [sillDrag, setSillDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [paint, setPaint] = useState<{ pageKey: string; w: number; h: number; id: number } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const zoomAnchor = useRef<{ relX: number; relY: number; clientX: number; clientY: number } | null>(null);
  const view = clipViewRect(clip.rect);
  const pageKey = `${clip.planId}:${clip.page}:${view.x}:${view.y}:${view.w}:${view.h}`;
  const ready = paint?.pageKey === pageKey ? paint : null;
  const aspect = ready && ready.h > 0 ? ready.w / ready.h : null;
  const innerWidth = Math.max(1, frameWidth - FRAME_PAD * 2);
  const innerHeight = Math.max(1, frameHeightPx - FRAME_PAD * 2);
  const naturalHeight = aspect ? innerWidth / aspect : innerWidth;
  const fitted = fill && !pane && frameHeightPx > 0;
  const fitScale = fitted ? Math.min(1, innerHeight / naturalHeight) : 1;
  const baseWidth = innerWidth * fitScale;
  const paneSize = pane ? paneSheetSize(frameWidth, frameHeightPx, aspect, zoom, FRAME_PAD) : null;
  const sheetWidth = paneSize ? paneSize.width : baseWidth * zoom;
  const sheetHeight = paneSize ? paneSize.height : aspect ? sheetWidth / aspect : baseWidth;
  const frameHeight = aspect ? innerWidth / aspect + FRAME_PAD * 2 : 320;
  const pixelRatio = typeof window === "undefined" ? 2 : Math.max(2, window.devicePixelRatio || 1);
  const pixels = bucketPlanPixels(planViewPixels(Math.max(sheetWidth, sheetHeight), pixelRatio));

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      setFrameWidth(node.clientWidth);
      setFrameHeightPx(node.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const planId = clip.planId;
    const page = clip.page;
    const key = pageKey;
    if (!planId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(
          `/api/crm/raamstudio/plan-page?documentId=${encodeURIComponent(planId)}&page=${page + 1}&px=${pixels}&x=${view.x}&y=${view.y}&w=${view.w}&h=${view.h}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("render");
        const bitmap = await createImageBitmap(await response.blob());
        if (controller.signal.aborted) {
          bitmap.close();
          return;
        }
        const previous = bitmapRef.current;
        bitmapRef.current = bitmap;
        previous?.close();
        setFailed(false);
        setPaint((current) => ({ pageKey: key, w: bitmap.width, h: bitmap.height, id: (current?.id ?? 0) + 1 }));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setFailed(true);
      }
    })();
    return () => controller.abort();
  }, [clip.planId, clip.page, pageKey, pixels, view.x, view.y, view.w, view.h]);

  useEffect(() => () => {
    bitmapRef.current?.close();
    bitmapRef.current = null;
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    const anchor = zoomAnchor.current;
    if (!frame || !anchor) return;
    zoomAnchor.current = null;
    const sheet = frame.querySelector<HTMLElement>('[data-testid="raamstudio-clip-sheet"]');
    if (!sheet) return;
    const rect = frame.getBoundingClientRect();
    frame.scrollLeft = anchor.relX * sheet.offsetWidth - (anchor.clientX - rect.left);
    frame.scrollTop = anchor.relY * sheet.offsetHeight - (anchor.clientY - rect.top);
  }, [zoom, sheetWidth, sheetHeight]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const bitmap = bitmapRef.current;
    if (!canvas || !bitmap || !ready) return;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0);
    canvas.dataset.bitmapWidth = String(bitmap.width);
    canvas.dataset.bitmapHeight = String(bitmap.height);
  }, [ready, view.x, view.y, view.w, view.h, sheetWidth, sheetHeight]);

  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      const frame = frameRef.current;
      if (!frame) return;
      const over = event.target instanceof Node && frame.contains(event.target);
      if ((fill && !pane) || (!event.ctrlKey && !event.metaKey)) return;
      if (!over) return;
      event.preventDefault();
      if (event.buttons !== 0 || !event.deltaY) return;
      const sheet = frame.querySelector<HTMLElement>('[data-testid="raamstudio-clip-sheet"]');
      if (!sheet) return;
      const box = sheet.getBoundingClientRect();
      zoomAnchor.current = {
        relX: (event.clientX - box.left) / Math.max(1, box.width),
        relY: (event.clientY - box.top) / Math.max(1, box.height),
        clientX: event.clientX,
        clientY: event.clientY,
      };
      setZoom((current) => clampZoom(current * Math.exp(-event.deltaY * 0.0015)));
    };
    window.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => window.removeEventListener("wheel", onWheel, { capture: true });
  }, [fill, pane]);
  const visible = numbers.flatMap((number) => {
    if (number.planName !== planName || number.page !== clip.page) return [];
    const placed = localPointInClip(clip.rect, number.x, number.y);
    if (!placed.inside) return [];
    const local = localPointInClip(view, number.x, number.y);
    const moved = drag?.id === number.id
      ? { x: local.x + drag.dx, y: local.y + drag.dy }
      : { x: local.x, y: local.y };
    return [{ ...number, ...moved }];
  });

  function originalLocal(localX: number, localY: number) {
    const page = pagePointInClip(view, localX, localY);
    const local = localPointInClip(clip.rect, page.x, page.y);
    return {
      x: Math.min(1, Math.max(0, local.x)),
      y: Math.min(1, Math.max(0, local.y)),
    };
  }

  function localOf(event: ReactPointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - box.left) / Math.max(1, box.width))),
      y: Math.min(1, Math.max(0, (event.clientY - box.top) / Math.max(1, box.height))),
    };
  }

  return (
    <article className={pane ? "flex h-full min-h-[calc(100dvh-15rem)] w-full shrink-0 basis-full snap-start flex-col rounded-lg border border-black/10 bg-white p-2" : fill ? "flex min-h-0 flex-1 flex-col rounded-lg border border-black/10 bg-white p-2" : "rounded-lg border border-black/10 bg-white p-2"} data-testid="raamstudio-clip-view" data-clip-name={clip.name} data-clip-kind={clip.kind}>
      <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{clip.name} <span className="font-normal text-muted-foreground">· {clip.kind}</span></p>
        {fill && !pane ? null : (
          <div className="ml-auto flex items-center gap-1">
            <button type="button" className="rounded border px-2 py-0.5 text-sm" aria-label="Uitzoomen" onClick={() => setZoom((value) => clampZoom(value - 0.25))}>−</button>
            <button type="button" className="rounded border px-2 py-0.5 text-xs" onClick={() => { zoomAnchor.current = null; setZoom(1); const frame = frameRef.current; if (frame) { frame.scrollLeft = 0; frame.scrollTop = 0; } }}>Passend</button>
            <button type="button" className="rounded border px-2 py-0.5 text-sm" aria-label="Inzoomen" onClick={() => setZoom((value) => clampZoom(value + 0.25))}>+</button>
            <span className="w-10 text-right text-xs" data-testid="raamstudio-clip-zoom">{Math.round(zoom * 100)}%</span>
          </div>
        )}
      </div>
      <div ref={frameRef} className={pane ? "min-h-0 w-full flex-1 overflow-auto" : fill ? "min-h-0 flex-1 overflow-hidden" : "overflow-auto"} style={pane || fill ? { padding: FRAME_PAD } : { height: aspect ? frameHeight : undefined, minHeight: aspect ? undefined : frameHeight, padding: FRAME_PAD }} data-testid="raamstudio-clip-scroll" data-overflow={fill && !pane ? "hidden" : "auto"}>
      <div className="relative overflow-hidden bg-neutral-100" style={{ width: sheetWidth, height: sheetHeight, marginInline: zoom <= 1 ? "auto" : undefined }} data-testid="raamstudio-clip-sheet" data-zoom={zoom}>
        <canvas
          ref={canvasRef}
          aria-label={clip.name}
          data-testid="raamstudio-clip-bitmap"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        {!ready ? (
          <p className="absolute left-3 top-3 text-sm text-muted-foreground" data-testid="raamstudio-clip-loading">
            {failed ? "De tekening kon niet worden geopend." : "Tekening laden…"}
          </p>
        ) : null}
        <div
          className="absolute inset-0"
          data-testid="raamstudio-clip-surface"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const here = localOf(event);
            if (onPlaceSill) {
              const pagePoint = pagePointInClip(view, here.x, here.y);
              onPlaceSill(clip.index, pagePoint.x, pagePoint.y);
              return;
            }
            if (!onPlace) return;
            const point = originalLocal(here.x, here.y);
            onPlace(clip.index, point.x, point.y);
          }}
        >
          {visible.map((number) => (
            <button
              key={number.id}
              type="button"
              data-testid="raamstudio-clip-number"
              data-number={number.label}
              className="absolute z-10 flex h-7 min-w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#cd2341] bg-white px-1 text-xs font-semibold text-[#cd2341]"
              style={{ left: `${number.x * 100}%`, top: `${number.y * 100}%` }}
              onPointerDown={(event) => {
                event.stopPropagation();
                event.preventDefault();
                if (!onMove) return;
                const surface = event.currentTarget.parentElement;
                if (!surface) return;
                const box = surface.getBoundingClientRect();
                const start = {
                  x: (event.clientX - box.left) / Math.max(1, box.width),
                  y: (event.clientY - box.top) / Math.max(1, box.height),
                };
                const origin = { x: number.x, y: number.y };
                const id = number.id;
                const move = (pointer: PointerEvent) => {
                  const next = {
                    x: (pointer.clientX - box.left) / Math.max(1, box.width),
                    y: (pointer.clientY - box.top) / Math.max(1, box.height),
                  };
                  setDrag({ id, dx: next.x - start.x, dy: next.y - start.y });
                };
                const up = (pointer: PointerEvent) => {
                  window.removeEventListener("pointermove", move);
                  window.removeEventListener("pointerup", up);
                  const next = {
                    x: Math.min(1, Math.max(0, origin.x + (pointer.clientX - box.left) / Math.max(1, box.width) - start.x)),
                    y: Math.min(1, Math.max(0, origin.y + (pointer.clientY - box.top) / Math.max(1, box.height) - start.y)),
                  };
                  setDrag(null);
                  const page = pagePointInClip(view, next.x, next.y);
                  onMove(id, page.x, page.y);
                };
                window.addEventListener("pointermove", move);
                window.addEventListener("pointerup", up);
              }}
            >
              {number.label}
            </button>
          ))}
          {onEditMeasure ? visible.map((number) => {
            const measure = measures?.find((item) => item.number === number.label);
            return (
              <span key={`size-${number.id}`}>
                <MeasureTag
                  text={measure?.width || "???"}
                  number={number.label}
                  orientation="width"
                  testId="raamstudio-facade-width"
                  anchorX={number.x}
                  anchorY={number.y}
                  dx={measure?.widthDx ?? 0}
                  dy={measure?.widthDy ?? 0}
                  transform="translate(-50%, 0)"
                  stack="15px"
                  onCommit={(value) => onEditMeasure(number.label, "width", value)}
                  onMove={onMoveMeasure ? (dx, dy) => onMoveMeasure(number.label, "width", dx, dy) : undefined}
                />
                <MeasureTag
                  text={measure?.height || "???"}
                  number={number.label}
                  orientation="height"
                  testId="raamstudio-facade-height"
                  anchorX={number.x}
                  anchorY={number.y}
                  dx={measure?.heightDx ?? 0}
                  dy={measure?.heightDy ?? 0}
                  transform="translate(16px, -50%)"
                  onCommit={(value) => onEditMeasure(number.label, "height", value)}
                  onMove={onMoveMeasure ? (dx, dy) => onMoveMeasure(number.label, "height", dx, dy) : undefined}
                />
              </span>
            );
          }) : null}
          {(sills ?? []).flatMap((sill) => {
            if (sill.clipIndex !== clip.index) return [];
            const local = localPointInClip(view, sill.x, sill.y);
            if (!local.inside) return [];
            const at = sillDrag?.id === sill.id ? sillDrag : { x: local.x, y: local.y };
            const colors = RAAMINFO_COLORS[sill.category ?? "Onderaansluiting"] ?? RAAMINFO_COLORS.Onderaansluiting;
            return [(
              <button
                key={sill.id}
                type="button"
                data-testid="raamstudio-sill"
                data-sill-id={sill.id}
                data-text={sill.text}
                data-category={sill.category ?? "Onderaansluiting"}
                data-x={sill.x}
                data-y={sill.y}
                data-line={colors.line}
                data-pale={colors.pale}
                data-ink={colors.text}
                className="absolute z-30 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none whitespace-nowrap rounded-[3px] border px-1 py-px text-[11px] font-medium active:cursor-grabbing"
                style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, borderColor: colors.line, background: colors.pale, color: colors.text }}
                title="Sleep het label."
                onPointerDown={(event) => {
                  event.stopPropagation();
                  event.preventDefault();
                  if (!onMoveSill || event.button !== 0) return;
                  const surface = event.currentTarget.parentElement;
                  if (!surface) return;
                  const box = surface.getBoundingClientRect();
                  const origin = { x: local.x, y: local.y };
                  const start = { x: event.clientX, y: event.clientY };
                  let moved = false;
                  const move = (pointer: PointerEvent) => {
                    if (Math.hypot(pointer.clientX - start.x, pointer.clientY - start.y) < 4) return;
                    moved = true;
                    setSillDrag({
                      id: sill.id,
                      x: Math.min(1, Math.max(0, origin.x + (pointer.clientX - start.x) / Math.max(1, box.width))),
                      y: Math.min(1, Math.max(0, origin.y + (pointer.clientY - start.y) / Math.max(1, box.height))),
                    });
                  };
                  const up = (pointer: PointerEvent) => {
                    window.removeEventListener("pointermove", move);
                    window.removeEventListener("pointerup", up);
                    if (!moved) {
                      setSillDrag(null);
                      return;
                    }
                    const next = {
                      x: Math.min(1, Math.max(0, origin.x + (pointer.clientX - start.x) / Math.max(1, box.width))),
                      y: Math.min(1, Math.max(0, origin.y + (pointer.clientY - start.y) / Math.max(1, box.height))),
                    };
                    setSillDrag(null);
                    const pagePoint = pagePointInClip(view, next.x, next.y);
                    onMoveSill(sill.id, pagePoint.x, pagePoint.y);
                  };
                  window.addEventListener("pointermove", move);
                  window.addEventListener("pointerup", up);
                }}
              >
                {sill.text}
              </button>
            )];
          })}
        </div>
      </div>
      </div>
      {onRemove && !fill && !pane ? (
        <ul className="mt-2 space-y-1">
          {visible.map((number) => (
            <li key={number.id} className="flex items-center justify-between text-xs">
              <span>{number.label}</span>
              <button type="button" className="text-muted-foreground underline" onClick={() => onRemove(number.id)}>Weg</button>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

function MeasureTag({
  text,
  number,
  orientation,
  testId,
  anchorX,
  anchorY,
  dx,
  dy,
  transform,
  drop = 0,
  stack = "0px",
  side = 0,
  onCommit,
  onMove,
}: {
  text: string;
  number: string;
  orientation: "width" | "height";
  testId: string;
  anchorX: number;
  anchorY: number;
  dx: number;
  dy: number;
  transform: string;
  drop?: number;
  stack?: string;
  side?: number;
  onCommit: (value: string) => void;
  onMove?: (dx: number, dy: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const skipCommit = useRef(false);
  const place = drag ?? { dx, dy };
  const style = {
    left: `${(anchorX + place.dx + side) * 100}%`,
    top: `calc(${(anchorY + place.dy + drop) * 100}% + ${stack})`,
    transform,
    zIndex: drag || Math.abs(place.dx) + Math.abs(place.dy) > 0.001 ? 30 : 20,
  };
  if (editing) {
    return (
      <input
        autoFocus
        inputMode="decimal"
        aria-label={`${orientation === "width" ? "Breedte" : "Hoogte"} ${number}`}
        className="absolute z-20 h-5 w-14 rounded border border-black/30 bg-white px-0.5 text-center text-[10px] leading-none"
        style={style}
        value={value}
        data-testid={testId}
        data-number={number}
        data-editing="true"
        onChange={(event) => setValue(event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            onCommit(value);
            setEditing(false);
          }
          if (event.key === "Escape") {
            skipCommit.current = true;
            setEditing(false);
          }
        }}
        onBlur={() => {
          if (skipCommit.current) {
            skipCommit.current = false;
            return;
          }
          onCommit(value);
          setEditing(false);
        }}
      />
    );
  }
  return (
    <button
      type="button"
      className="absolute z-20 cursor-grab touch-none whitespace-nowrap rounded bg-white/90 px-0.5 py-0 text-[9px] font-medium leading-none text-black active:cursor-grabbing"
      style={style}
      data-testid={testId}
      data-number={number}
      data-value={text}
      data-dx={place.dx}
      data-dy={place.dy}
      title="Sleep de maat. Dubbelklik om ze te wijzigen."
      onPointerDown={(event) => {
        if (event.button !== 0 || !onMove) {
          event.stopPropagation();
          return;
        }
        event.stopPropagation();
        const sheet = event.currentTarget.closest("[data-testid='raamstudio-clip-sheet']");
        if (!(sheet instanceof HTMLElement)) return;
        const box = sheet.getBoundingClientRect();
        const start = { x: event.clientX, y: event.clientY, dx: place.dx, dy: place.dy };
        let moved = false;
        const move = (pointer: PointerEvent) => {
          if (Math.hypot(pointer.clientX - start.x, pointer.clientY - start.y) < 4) return;
          moved = true;
          const nextDx = Math.min(1 - anchorX, Math.max(-anchorX, start.dx + (pointer.clientX - start.x) / Math.max(1, box.width)));
          const nextDy = Math.min(1 - anchorY, Math.max(-anchorY, start.dy + (pointer.clientY - start.y) / Math.max(1, box.height)));
          setDrag({ dx: nextDx, dy: nextDy });
        };
        const up = (pointer: PointerEvent) => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          if (!moved) return;
          const nextDx = Math.min(1 - anchorX, Math.max(-anchorX, start.dx + (pointer.clientX - start.x) / Math.max(1, box.width)));
          const nextDy = Math.min(1 - anchorY, Math.max(-anchorY, start.dy + (pointer.clientY - start.y) / Math.max(1, box.height)));
          setDrag(null);
          onMove(nextDx, nextDy);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setDrag(null);
        setValue(text === "???" ? "" : text);
        setEditing(true);
      }}
    >
      {text}
    </button>
  );
}
