"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link } from "@/i18n/navigation";
import {
  GOOGLE_VIEW_H,
  GOOGLE_VIEW_W,
  GOOGLE_ZOOM_STEP,
  cameraToward,
  clampGoogleZoom,
  googleMapView,
  nextWheelZoom,
  panCamera,
  wheelPixels,
  type GoogleMapCamera,
} from "@/lib/service/google-map";

export type MapHoverCopy = {
  customer: string;
  description: string;
  status: string;
  place: string;
  noTrace: string;
  visit: string;
  zoomIn: string;
  zoomOut: string;
  showAll: string;
  mapLabel: string;
};

export const MAP_HOVER_COPY: MapHoverCopy = {
  customer: "Klant",
  description: "Omschrijving",
  status: "Status",
  place: "Plaats",
  noTrace: "Geen track and trace.",
  visit: "Interventie",
  zoomIn: "Inzoomen",
  zoomOut: "Uitzoomen",
  showAll: "Toon puntenwolk en wagens",
  mapLabel: "Google Maps met openstaande dossiers en voorbeeldwagens",
};

export type GoogleMarker = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  href: string | null;
  kind: "dossier" | "intervention" | "van";
  color: string;
  status?: string;
  testId: string;
  dossierId: string | null;
  number: string | null;
  customer: string | null;
  title: string | null;
  description: string | null;
  statusLabel: string | null;
  place: string | null;
  planLabel: string | null;
};

function Pin({ kind, color }: { kind: GoogleMarker["kind"]; color: string }) {
  const fill = kind === "van" ? "#1a73e8" : color;
  return (
    <svg width="28" height="36" viewBox="0 0 28 36" aria-hidden className="block">
      <path d="M14 0C6.3 0 0 6.2 0 13.8 0 24 14 36 14 36s14-12 14-22.2C28 6.2 21.7 0 14 0z" fill={fill} />
      {kind === "van" ? <rect x="8" y="10" width="12" height="7" rx="1.5" fill="#fff" /> : <circle cx="14" cy="14" r="5" fill="#fff" />}
    </svg>
  );
}

export function GoogleServiceMap({ markers, copy = MAP_HOVER_COPY }: { markers: GoogleMarker[]; copy?: MapHoverCopy }) {
  const points = markers.map((marker) => ({ id: marker.id, lat: marker.lat, lng: marker.lng }));
  const fitted = googleMapView(points);
  const [camera, setCamera] = useState<GoogleMapCamera | null>(null);
  const view = camera ? googleMapView(points, camera) : fitted;
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number; lat: number; lng: number; zoom: number } | null>(null);
  const pendingPan = useRef<GoogleMapCamera | null>(null);
  const panFrame = useRef<number | null>(null);
  const placed = new Map(view.markers.map((marker) => [marker.id, marker]));

  const viewRef = useRef(view);
  viewRef.current = view;

  function zoomBy(delta: number) {
    const zoom = clampGoogleZoom(view.zoom + delta);
    setCamera({ zoom, lat: view.centerLat, lng: view.centerLng });
  }

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    let pendingZoom: number | null = null;
    let frameId = 0;
    let cursorX = GOOGLE_VIEW_W / 2;
    let cursorY = GOOGLE_VIEW_H / 2;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = node.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return;
      const base = pendingZoom ?? viewRef.current.zoom;
      pendingZoom = nextWheelZoom(base, wheelPixels(event.deltaY, event.deltaMode));
      cursorX = ((event.clientX - box.left) / box.width) * GOOGLE_VIEW_W;
      cursorY = ((event.clientY - box.top) / box.height) * GOOGLE_VIEW_H;
      if (frameId) return;
      frameId = requestAnimationFrame(() => {
        frameId = 0;
        const zoom = pendingZoom;
        pendingZoom = null;
        const current = viewRef.current;
        if (zoom == null || zoom === current.zoom) return;
        setCamera(cameraToward(
          { zoom: current.zoom, lat: current.centerLat, lng: current.centerLng },
          GOOGLE_VIEW_W,
          GOOGLE_VIEW_H,
          cursorX,
          cursorY,
          zoom,
        ));
      });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", onWheel);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, []);

  function flushPan() {
    if (panFrame.current != null) {
      cancelAnimationFrame(panFrame.current);
      panFrame.current = null;
    }
    const pan = pendingPan.current;
    pendingPan.current = null;
    if (pan) setCamera(pan);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("a, button")) return;
    const current = viewRef.current;
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lat: current.centerLat,
      lng: current.centerLng,
      zoom: current.zoom,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    const box = frame.current?.getBoundingClientRect();
    if (!start || start.pointerId !== event.pointerId || !box || box.width < 1 || box.height < 1) return;
    const dx = ((event.clientX - start.x) / box.width) * GOOGLE_VIEW_W;
    const dy = ((event.clientY - start.y) / box.height) * GOOGLE_VIEW_H;
    pendingPan.current = panCamera({ zoom: start.zoom, lat: start.lat, lng: start.lng }, dx, dy);
    if (panFrame.current != null) return;
    panFrame.current = requestAnimationFrame(() => {
      panFrame.current = null;
      const pan = pendingPan.current;
      pendingPan.current = null;
      if (pan) setCamera(pan);
    });
  }

  return (
    <div
      ref={frame}
      className="relative w-full max-w-full cursor-grab touch-none overflow-hidden bg-[#e5e3df] active:cursor-grabbing"
      style={{ aspectRatio: `${GOOGLE_VIEW_W} / ${GOOGLE_VIEW_H}` }}
      data-testid="google-map"
      role="group"
      aria-label={copy.mapLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => {
        if (drag.current?.pointerId === event.pointerId) drag.current = null;
        flushPan();
      }}
      onPointerCancel={(event) => {
        if (drag.current?.pointerId === event.pointerId) drag.current = null;
        flushPan();
      }}
    >
      {view.tiles.map((tile) => (
        <img
          key={tile.key}
          alt=""
          draggable={false}
          src={tile.url}
          data-testid="google-map-tile"
          className="absolute max-w-none select-none"
          style={{
            left: `${(tile.left / view.width) * 100}%`,
            top: `${(tile.top / view.height) * 100}%`,
            width: `${(tile.size / view.width) * 100}%`,
            height: `${(tile.size / view.height) * 100}%`,
          }}
        />
      ))}
      {markers.map((marker) => {
        const spot = placed.get(marker.id);
        if (!spot) return null;
        const below = spot.top < view.height * 0.32;
        const align = spot.left < view.width * 0.34 ? "left-0" : spot.left > view.width * 0.66 ? "right-0" : "left-1/2 -translate-x-1/2";
        return (
          <div
            key={marker.id}
            className="group absolute z-10 -translate-x-1/2 -translate-y-full hover:z-30 focus-within:z-30"
            style={{ left: `${(spot.left / view.width) * 100}%`, top: `${(spot.top / view.height) * 100}%` }}
            data-testid={marker.testId}
            data-status={marker.status}
            data-color={marker.color}
          >
            <button type="button" className="block min-h-11 min-w-11 touch-manipulation" aria-label={marker.label}>
              <Pin kind={marker.kind} color={marker.color} />
            </button>
            <div
              data-testid="service-map-summary"
              className={`absolute z-30 hidden w-[min(15rem,calc(100vw-3rem))] group-hover:block group-focus-within:block ${below ? "top-full pt-1" : "bottom-full pb-1"} ${align}`}
            >
              <div className="rounded bg-white p-2 text-sm leading-snug shadow">
                {marker.dossierId && marker.number ? (
                  <Link href={`/dienst-na-verkoop/dossiers/${marker.dossierId}`} data-testid="service-map-summary-link" className="inline-flex min-h-11 items-center font-medium underline">
                    {marker.number}
                  </Link>
                ) : (
                  <div className="font-medium">{marker.title}</div>
                )}
                {marker.customer ? <div>{copy.customer}: {marker.customer}</div> : null}
                {marker.title && marker.dossierId ? <div className="break-words">{marker.title}</div> : null}
                {marker.description ? <div className="break-words">{copy.description}: {marker.description}</div> : null}
                {marker.statusLabel ? <div>{copy.status}: {marker.statusLabel}</div> : null}
                {marker.planLabel ? <div>{copy.visit} · {marker.planLabel}</div> : null}
                {marker.href && marker.place ? (
                  <a href={marker.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">
                    {copy.place}: {marker.place}
                  </a>
                ) : marker.place ? (
                  <div>{copy.place}: {marker.place}</div>
                ) : null}
                {marker.kind === "van" ? <div>{copy.noTrace}</div> : null}
              </div>
            </div>
          </div>
        );
      })}
      <div className="absolute right-2 top-2 z-20 flex cursor-pointer flex-col overflow-hidden rounded bg-white shadow">
        <button type="button" className="h-11 w-11 border-b text-xl" aria-label={copy.zoomIn} onClick={() => zoomBy(GOOGLE_ZOOM_STEP)}>+</button>
        <button type="button" className="h-11 w-11 border-b text-xl" aria-label={copy.zoomOut} onClick={() => zoomBy(-GOOGLE_ZOOM_STEP)}>−</button>
        <button type="button" className="h-11 px-2 text-xs" aria-label={copy.showAll} onClick={() => setCamera(null)}>Alles</button>
      </div>
      <a
        href="https://www.google.com/maps/@51.05,4.4,8z?hl=nl"
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-2 left-2 z-20 cursor-pointer rounded bg-white/95 px-2 py-1 text-xs font-medium text-[#1a73e8]"
      >
        Google Maps
      </a>
    </div>
  );
}
