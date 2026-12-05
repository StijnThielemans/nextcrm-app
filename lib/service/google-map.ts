/** Google roadmap tiles. The picture is the Google Maps road map. */
export const GOOGLE_TILE = 256;
export const GOOGLE_VIEW_W = 960;
export const GOOGLE_VIEW_H = 640;
export const GOOGLE_ZOOM_MIN = 6;
export const GOOGLE_ZOOM_MAX = 14;
const WHEEL_STEP = 80;

export type GeoPoint = { id: string; lat: number; lng: number };

export type GoogleMapCamera = { zoom: number; lat: number; lng: number };

export type GoogleMapScene = {
  zoom: number;
  width: number;
  height: number;
  centerLat: number;
  centerLng: number;
  tiles: { key: string; url: string; left: number; top: number }[];
  markers: { id: string; left: number; top: number }[];
};

export function worldPixel(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = GOOGLE_TILE * 2 ** zoom;
  const x = ((lng + 180) / 360) * scale;
  const latRad = (lat * Math.PI) / 180;
  const y = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * scale;
  return { x, y };
}

export function pixelToGeo(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = GOOGLE_TILE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return { lat, lng };
}

function tileUrl(x: number, y: number, zoom: number): string {
  const host = (x + y) & 3;
  return `https://mt${host}.google.com/vt/lyrs=m&hl=nl&x=${x}&y=${y}&z=${zoom}`;
}

function sceneAt(
  points: GeoPoint[],
  zoom: number,
  center: { x: number; y: number },
  width: number,
  height: number,
): GoogleMapScene {
  const originX = center.x - width / 2;
  const originY = center.y - height / 2;
  const x0 = Math.floor(originX / GOOGLE_TILE);
  const y0 = Math.floor(originY / GOOGLE_TILE);
  const x1 = Math.floor((originX + width) / GOOGLE_TILE);
  const y1 = Math.floor((originY + height) / GOOGLE_TILE);
  const tiles: GoogleMapScene["tiles"] = [];
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) {
      tiles.push({
        key: `${zoom}-${x}-${y}`,
        url: tileUrl(x, y, zoom),
        left: x * GOOGLE_TILE - originX,
        top: y * GOOGLE_TILE - originY,
      });
    }
  }
  const groups = new Map<string, string[]>();
  const raw = points.map((point) => ({ point, pixel: worldPixel(point.lat, point.lng, zoom) }));
  for (const item of raw) {
    const key = `${item.pixel.x.toFixed(0)},${item.pixel.y.toFixed(0)}`;
    const group = groups.get(key) ?? [];
    group.push(item.point.id);
    groups.set(key, group);
  }
  const markers = raw.map((item) => {
    const key = `${item.pixel.x.toFixed(0)},${item.pixel.y.toFixed(0)}`;
    const group = groups.get(key) ?? [item.point.id];
    const index = group.indexOf(item.point.id);
    let x = item.pixel.x;
    let y = item.pixel.y;
    if (group.length > 1) {
      const angle = (index / group.length) * Math.PI * 2;
      x += Math.cos(angle) * 22;
      y += Math.sin(angle) * 22;
    }
    return { id: item.point.id, left: x - originX, top: y - originY };
  });
  const geo = pixelToGeo(center.x, center.y, zoom);
  return { zoom, width, height, centerLat: geo.lat, centerLng: geo.lng, tiles, markers };
}

/** Highest zoom that still keeps every point inside the view. */
export function googleMapView(
  points: GeoPoint[],
  camera?: GoogleMapCamera,
  size: { width: number; height: number } = { width: GOOGLE_VIEW_W, height: GOOGLE_VIEW_H },
): GoogleMapScene {
  const { width, height } = size;
  if (camera) {
    return sceneAt(points, camera.zoom, worldPixel(camera.lat, camera.lng, camera.zoom), width, height);
  }
  const padding = 64;
  const usableW = width - padding * 2;
  const usableH = height - padding * 2;
  const source = points.length > 0 ? points : [{ id: "vlaanderen", lat: 51.05, lng: 4.4 }];
  for (let zoom = 11; zoom >= 6; zoom -= 1) {
    const pixels = source.map((point) => worldPixel(point.lat, point.lng, zoom));
    const minX = Math.min(...pixels.map((pixel) => pixel.x));
    const maxX = Math.max(...pixels.map((pixel) => pixel.x));
    const minY = Math.min(...pixels.map((pixel) => pixel.y));
    const maxY = Math.max(...pixels.map((pixel) => pixel.y));
    if (maxX - minX <= usableW && maxY - minY <= usableH) {
      return sceneAt(source, zoom, { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, width, height);
    }
  }
  const fallback = worldPixel(51.05, 4.4, 6);
  return sceneAt(source, 6, fallback, width, height);
}

export function clampGoogleZoom(zoom: number): number {
  return Math.min(GOOGLE_ZOOM_MAX, Math.max(GOOGLE_ZOOM_MIN, zoom));
}

/** Pixel distance of one wheel event. One mouse notch is about one zoom level. */
export function wheelPixels(deltaY: number, deltaMode: number): number {
  if (deltaMode === 1) return deltaY * 16;
  if (deltaMode === 2) return deltaY * GOOGLE_VIEW_H;
  return deltaY;
}

/** Scroll down zooms out. Small trackpad deltas accumulate until they make one level. */
export function nextWheelZoom(zoom: number, accumulatedPixels: number): { zoom: number; rest: number } {
  if (Math.abs(accumulatedPixels) < WHEEL_STEP) return { zoom, rest: accumulatedPixels };
  const levels = Math.trunc(accumulatedPixels / WHEEL_STEP);
  return { zoom: clampGoogleZoom(zoom - levels), rest: accumulatedPixels - levels * WHEEL_STEP };
}

/** The place under the cursor stays under the cursor when the zoom changes. */
export function cameraToward(
  camera: GoogleMapCamera,
  viewWidth: number,
  viewHeight: number,
  cursorX: number,
  cursorY: number,
  nextZoom: number,
): GoogleMapCamera {
  const zoom = clampGoogleZoom(nextZoom);
  if (zoom === camera.zoom) return { zoom: camera.zoom, lat: camera.lat, lng: camera.lng };
  const center = worldPixel(camera.lat, camera.lng, camera.zoom);
  const worldX = center.x - viewWidth / 2 + cursorX;
  const worldY = center.y - viewHeight / 2 + cursorY;
  const geo = pixelToGeo(worldX, worldY, camera.zoom);
  const next = worldPixel(geo.lat, geo.lng, zoom);
  const nextCenter = pixelToGeo(next.x - cursorX + viewWidth / 2, next.y - cursorY + viewHeight / 2, zoom);
  return { zoom, lat: nextCenter.lat, lng: nextCenter.lng };
}
