"use client";

import { useEffect, useRef, useState } from "react";
import { photoNumberPercent } from "@/lib/projectleiding/werffoto-numbering";

export type PhotoNumberMark = {
  number: string;
  x: number;
  y: number;
  active?: boolean;
  points?: [number, number][] | null;
  rect?: [number, number, number, number] | null;
};

function remember(image: HTMLImageElement, setNatural: (size: { width: number; height: number }) => void) {
  if (image.naturalWidth >= 1 && image.naturalHeight >= 1) {
    setNatural({ width: image.naturalWidth, height: image.naturalHeight });
  }
}

/** Badges for a photo whose box already matches the image. */
export function PhotoNumberBadges({
  marks,
  naturalWidth,
  naturalHeight,
  badgeTestId = "photo-number",
}: {
  marks: readonly PhotoNumberMark[];
  naturalWidth: number;
  naturalHeight: number;
  badgeTestId?: string;
}) {
  return (
    <>
      {marks.map((mark, index) => {
        const place = photoNumberPercent(mark.x, mark.y, naturalWidth, naturalHeight);
        if (!place || !mark.number.trim()) return null;
        const quiet = mark.active === false;
        return (
          <span
            key={`${mark.number}-badge-${index}`}
            data-testid={badgeTestId}
            data-number={mark.number}
            data-active={quiet ? "false" : "true"}
            className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#f23d36] font-bold leading-none text-white shadow"
            style={{
              left: place.left,
              top: place.top,
              minWidth: quiet ? 22 : 28,
              height: quiet ? 22 : 28,
              padding: "0 4px",
              fontSize: mark.number.length > 3 ? 9 : 12,
              opacity: quiet ? 0.7 : 1,
            }}
          >
            {mark.number}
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
  maxHeightClass,
  badgeTestId = "photo-number",
  onError,
  onPlace,
}: {
  src: string;
  alt: string;
  marks: readonly PhotoNumberMark[];
  maxHeightClass: string;
  badgeTestId?: string;
  onError?: () => void;
  onPlace?: (x: number, y: number) => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    setNatural(null);
    const image = imgRef.current;
    if (image) remember(image, setNatural);
  }, [src]);

  return (
    <div className="relative inline-block max-w-full align-top">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        className={`block h-auto w-auto max-w-full rounded border bg-white ${maxHeightClass} ${onPlace ? "cursor-crosshair" : ""}`}
        onLoad={(event) => remember(event.currentTarget, setNatural)}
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
      {natural ? (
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
            badgeTestId={badgeTestId}
          />
        </>
      ) : null}
    </div>
  );
}
