"use client";

import { useRef, useState, type PointerEvent } from "react";
import {
  GOOGLE_TILE,
  GOOGLE_VIEW_H,
  GOOGLE_VIEW_W,
  googleMapView,
  pixelToGeo,
  worldPixel,
  type GoogleMapCamera,
} from "@/lib/service/google-map";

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

export function GoogleServiceMap({ markers }: { markers: GoogleMarker[] }) {
  const points = markers.map((marker) => ({ id: marker.id, lat: marker.lat, lng: marker.lng }));
  const fitted = googleMapView(points);
  const [camera, setCamera] = useState<GoogleMapCamera | null>(null);
  const view = camera ? googleMapView(points, camera) : fitted;
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; lat: number; lng: number } | null>(null);
  const placed = new Map(view.markers.map((marker) => [marker.id, marker]));

  function zoomBy(delta: number) {
    const zoom = Math.min(14, Math.max(6, view.zoom + delta));
    setCamera({ zoom, lat: view.centerLat, lng: view.centerLng });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("a, button")) return;
    drag.current = { x: event.clientX, y: event.clientY, lat: view.centerLat, lng: view.centerLng };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    const box = frame.current?.getBoundingClientRect();
    if (!start || !box) return;
    const dx = ((event.clientX - start.x) / box.width) * GOOGLE_VIEW_W;
    const dy = ((event.clientY - start.y) / box.height) * GOOGLE_VIEW_H;
    if (Math.hypot(dx, dy) < 3) return;
    const origin = worldPixel(start.lat, start.lng, view.zoom);
    const next = pixelToGeo(origin.x - dx, origin.y - dy, view.zoom);
    setCamera({ zoom: view.zoom, lat: next.lat, lng: next.lng });
  }

  return (
    <div
      ref={frame}
      className="relative w-full max-w-full touch-none overflow-hidden bg-[#e5e3df]"
      style={{ aspectRatio: `${GOOGLE_VIEW_W} / ${GOOGLE_VIEW_H}` }}
      data-testid="google-map"
      role="group"
      aria-label="Google Maps met de puntenwolk van dossiers en de voorbeeldwagens"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => { drag.current = null; }}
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
            width: `${(GOOGLE_TILE / view.width) * 100}%`,
            height: `${(GOOGLE_TILE / view.height) * 100}%`,
          }}
        />
      ))}
      {markers.map((marker) => {
        const spot = placed.get(marker.id);
        if (!spot) return null;
        const className = "absolute z-10 block -translate-x-1/2 -translate-y-full";
        const style = { left: `${(spot.left / view.width) * 100}%`, top: `${(spot.top / view.height) * 100}%` };
        const pin = <Pin kind={marker.kind} color={marker.color} />;
        if (!marker.href) {
          return (
            <span key={marker.id} className={className} style={style} data-testid={marker.testId} data-status={marker.status} data-color={marker.color} aria-label={marker.label} data-left={spot.left} data-top={spot.top}>
              {pin}
            </span>
          );
        }
        return (
          <a
            key={marker.id}
            href={marker.href}
            target="_blank"
            rel="noopener noreferrer"
            className={className}
            style={style}
            data-testid={marker.testId}
            data-status={marker.status}
            data-color={marker.color}
            aria-label={marker.label}
            data-left={spot.left}
            data-top={spot.top}
          >
            {pin}
          </a>
        );
      })}
      <div className="absolute right-2 top-2 z-20 flex flex-col overflow-hidden rounded bg-white shadow">
        <button type="button" className="h-11 w-11 border-b text-xl" aria-label="Inzoomen" onClick={() => zoomBy(1)}>+</button>
        <button type="button" className="h-11 w-11 border-b text-xl" aria-label="Uitzoomen" onClick={() => zoomBy(-1)}>−</button>
        <button type="button" className="h-11 px-2 text-xs" aria-label="Toon puntenwolk en wagens" onClick={() => setCamera(null)}>Alles</button>
      </div>
      <a
        href="https://www.google.com/maps/@51.05,4.4,8z?hl=nl"
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-2 left-2 z-20 rounded bg-white/95 px-2 py-1 text-xs font-medium text-[#1a73e8]"
      >
        Google Maps
      </a>
    </div>
  );
}
