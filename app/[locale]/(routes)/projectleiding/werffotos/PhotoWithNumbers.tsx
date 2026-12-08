"use client";

import { useEffect, useRef, useState } from "react";
import { RAAMINFO_COLORS } from "@/lib/raamstudio/workspace-model";
import {
  clampZoom,
  displaySize,
  photoBadgeSize,
  placePhotoBadges,
  wheelZoom,
  zoomPercent,
  type PhotoBadgePreset,
  type PlacedPhotoBadge,
} from "@/lib/projectleiding/werffoto-numbering";

export type PhotoNumberMark = {
  number: string;
  x: number;
  y: number;
  active?: boolean;
  points?: [number, number][] | null;
  rect?: [number, number, number, number] | null;
};

export type PhotoInfoLabel = {
  text: string;
  category: string | null;
  x: number;
  y: number;
};

function remember(
  image: HTMLImageElement,
  setNatural: (update: (current: { width: number; height: number } | null) => { width: number; height: number } | null) => void,
) {
  if (image.naturalWidth < 1 || image.naturalHeight < 1) return;
  setNatural((current) => (
    current && current.width === image.naturalWidth && current.height === image.naturalHeight
      ? current
      : { width: image.naturalWidth, height: image.naturalHeight }
  ));
}

function percent(value: number, span: number): string {
  return `${(value / span) * 100}%`;
}

/** Badges sit on the saved pixel. A badge moves only when it would cover another number. */
export function PhotoNumberBadges({
  marks,
  naturalWidth,
  naturalHeight,
  displayWidth,
  displayHeight,
  badgeTestId = "photo-number",
  preset = "editor",
}: {
  marks: readonly PhotoNumberMark[];
  naturalWidth: number;
  naturalHeight: number;
  displayWidth: number;
  displayHeight: number;
  badgeTestId?: string;
  /** Dossier photos use a much smaller mark than the numbering editor. */
  preset?: PhotoBadgePreset;
}) {
  const placed = placePhotoBadges(marks, naturalWidth, naturalHeight, displayWidth, displayHeight, preset);
  return (
    <>
      <svg
        viewBox={`0 0 ${naturalWidth} ${naturalHeight}`}
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {placed.map((badge, index) => badge.moved ? (
          <line
            key={`${badge.number}-leader-${index}`}
            x1={badge.anchorX}
            y1={badge.anchorY}
            x2={badge.badgeX}
            y2={badge.badgeY}
            stroke="#f23d36"
            strokeWidth={Math.max(1.5, naturalWidth * 0.002)}
          />
        ) : null)}
      </svg>
      {placed.map((badge, index) => {
        const mark = marks[index];
        const quiet = mark?.active === false;
        const size = photoBadgeSize(badge.number, preset);
        return (
          <span
            key={`${badge.number}-badge-${index}`}
            data-testid={badgeTestId}
            data-number={badge.number}
            data-active={quiet ? "false" : "true"}
            data-moved={badge.moved ? "true" : "false"}
            className={`pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#f23d36] font-bold leading-none text-white ${preset === "dossier" ? "border border-white" : "border-2 border-white shadow"}`}
            style={{
              left: percent(badge.badgeX, naturalWidth),
              top: percent(badge.badgeY, naturalHeight),
              width: size.width,
              height: size.height,
              fontSize: size.fontSize,
              opacity: quiet ? 0.7 : 1,
            }}
          >
            {badge.number}
          </span>
        );
      })}
    </>
  );
}

function LabelChips({
  labels,
  naturalWidth,
  naturalHeight,
}: {
  labels: readonly PhotoInfoLabel[];
  naturalWidth: number;
  naturalHeight: number;
}) {
  return (
    <>
      {labels.map((label, index) => {
        if (!label.text.trim() || !Number.isFinite(label.x) || !Number.isFinite(label.y)) return null;
        const colors = RAAMINFO_COLORS[label.category ?? ""] ?? { line: "#1769aa", pale: "#e2f0ff", text: "#104b7c" };
        return (
          <span
            key={`${label.text}-${index}`}
            data-testid="photo-info-label"
            className="pointer-events-none absolute z-20 max-w-[11rem] -translate-x-1/2 -translate-y-1/2 rounded-md border px-1.5 py-0.5 text-left text-[11px] font-semibold leading-tight"
            style={{
              left: percent(label.x, naturalWidth),
              top: percent(label.y, naturalHeight),
              background: colors.pale,
              color: colors.text,
              borderColor: colors.line,
            }}
          >
            {label.text}
          </span>
        );
      })}
    </>
  );
}

/** The window number sits on the photo itself, at the pixel stored by Werffoto's nummeren. */
export function PhotoWithNumbers({
  src,
  alt,
  marks,
  labels = [],
  maxHeightClass,
  badgeTestId = "photo-number",
  preset = "editor",
  zoomable = false,
  onError,
  onPlace,
}: {
  src: string;
  alt: string;
  marks: readonly PhotoNumberMark[];
  labels?: readonly PhotoInfoLabel[];
  maxHeightClass: string;
  badgeTestId?: string;
  preset?: PhotoBadgePreset;
  zoomable?: boolean;
  onError?: () => void;
  onPlace?: (x: number, y: number) => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [rendered, setRendered] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const userZoom = useRef(false);

  useEffect(() => {
    setNatural(null);
    setRendered(null);
    userZoom.current = false;
    const image = imgRef.current;
    if (image) remember(image, setNatural);
  }, [src]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!zoomable || !natural || !frame) return;
    const id = requestAnimationFrame(() => {
      if (userZoom.current || frame.clientWidth < 2) return;
      const fit = Math.max(0.2, Math.min(1, (frame.clientWidth - 8) / natural.width));
      setZoom((current) => (Math.abs(current - fit) < 0.01 ? current : fit));
    });
    return () => cancelAnimationFrame(id);
  }, [natural, src, zoomable]);

  useEffect(() => {
    const node = frameRef.current;
    if (!node || !zoomable) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      userZoom.current = true;
      setZoom((current) => wheelZoom(current, event.deltaY));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [zoomable, src]);

  function measure(image: HTMLImageElement) {
    remember(image, setNatural);
    const bounds = image.getBoundingClientRect();
    if (bounds.width >= 1 && bounds.height >= 1) {
      setRendered((current) => (
        current && Math.abs(current.width - bounds.width) < 1 && Math.abs(current.height - bounds.height) < 1
          ? current
          : { width: bounds.width, height: bounds.height }
      ));
    }
  }

  const shown = natural && zoomable ? displaySize(natural.width, natural.height, zoom) : null;
  const display = shown ?? rendered;

  return (
    <div className="min-w-0 max-w-full space-y-1">
      {zoomable ? (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <button type="button" className="rounded border px-2 py-1" onClick={() => { userZoom.current = true; setZoom((current) => clampZoom(current / 1.2)); }}>−</button>
          <span className="min-w-10 text-center tabular-nums">{zoomPercent(zoom)}%</span>
          <button type="button" className="rounded border px-2 py-1" onClick={() => { userZoom.current = true; setZoom((current) => clampZoom(current * 1.2)); }}>+</button>
          <button
            type="button"
            className="rounded border px-2 py-1"
            onClick={() => {
              userZoom.current = false;
              const frame = frameRef.current;
              if (!natural || !frame) return;
              setZoom(Math.max(0.2, Math.min(1, (frame.clientWidth - 8) / natural.width)));
            }}
          >
            Passend
          </button>
        </div>
      ) : null}
      <div
        ref={frameRef}
        className={zoomable ? `w-full overflow-auto rounded border bg-white ${maxHeightClass}` : "max-w-full"}
      >
        {/* w-fit keeps the badge box equal to the image, even when a grid cell stretches. */}
        <div className="relative w-fit max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt={alt}
            className={`block bg-white ${zoomable ? "max-w-none" : `h-auto w-auto max-w-full ${maxHeightClass}`} ${onPlace ? "cursor-crosshair" : ""}`}
            style={shown ? { width: shown.width, height: shown.height } : undefined}
            onLoad={(event) => measure(event.currentTarget)}
            onError={() => onError?.()}
            onClick={onPlace ? (event) => {
              const image = event.currentTarget;
              const bounds = image.getBoundingClientRect();
              if (image.naturalWidth < 1 || bounds.width < 1 || bounds.height < 1) return;
              onPlace(
                ((event.clientX - bounds.left) / bounds.width) * image.naturalWidth,
                ((event.clientY - bounds.top) / bounds.height) * image.naturalHeight,
              );
            } : undefined}
          />
          {natural && display ? (
            <>
              <svg
                viewBox={`0 0 ${natural.width} ${natural.height}`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {marks.map((mark, index) => {
                  if (mark.points && mark.points.length >= 3) {
                    return (
                      <polygon
                        key={`${mark.number}-shape-${index}`}
                        points={mark.points.map((point) => point.join(",")).join(" ")}
                        fill={mark.active === false ? "rgba(242,61,54,0.08)" : "rgba(242,61,54,0.18)"}
                        stroke="#f23d36"
                        strokeWidth={Math.max(2, natural.width * 0.004)}
                      />
                    );
                  }
                  if (mark.rect && mark.rect.length === 4) {
                    return (
                      <rect
                        key={`${mark.number}-shape-${index}`}
                        x={mark.rect[0]}
                        y={mark.rect[1]}
                        width={mark.rect[2] - mark.rect[0]}
                        height={mark.rect[3] - mark.rect[1]}
                        fill={mark.active === false ? "rgba(242,61,54,0.08)" : "rgba(242,61,54,0.18)"}
                        stroke="#f23d36"
                        strokeWidth={Math.max(2, natural.width * 0.004)}
                      />
                    );
                  }
                  return null;
                })}
              </svg>
              <PhotoNumberBadges
                marks={marks}
                naturalWidth={natural.width}
                naturalHeight={natural.height}
                displayWidth={display.width}
                displayHeight={display.height}
                badgeTestId={badgeTestId}
                preset={preset}
              />
              <LabelChips labels={labels} naturalWidth={natural.width} naturalHeight={natural.height} />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export type { PlacedPhotoBadge };
