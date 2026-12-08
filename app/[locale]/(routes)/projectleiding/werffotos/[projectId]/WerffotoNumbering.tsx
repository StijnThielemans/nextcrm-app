"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { saveWerffotoNumberingAction, saveWerffotoPdfAction, suggestWerffotoOpeningAction } from "@/actions/crm/projectleiding/werffotos";
import { QuoteDossierLink } from "@/components/crm/QuoteDossierLink";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PhotoNumberBadges } from "@/app/[locale]/(routes)/projectleiding/werffotos/PhotoWithNumbers";
import { detectOpening } from "@/lib/projectleiding/opening-detect";
import { buildNumberedPhotoPdf } from "@/lib/projectleiding/werffoto-pdf";
import {
  addOpening,
  annotationCenter,
  applyNumber,
  clampZoom,
  displaySize,
  fitZoom,
  labelRadius,
  moveOpeningCorner,
  photoPoint,
  wheelZoom,
  zoomPercent,
  ZOOM_STEP,
  type PhotoAnnotation,
  type PhotoPoint,
} from "@/lib/projectleiding/werffoto-numbering";

const INVALID_NUMBER = "Gebruik bijvoorbeeld 0.1, 0.2a, -1.3b of P0.1.";
const MARK_ON = "Klik in het midden van het raam. Een lokaal segmentatiemodel (SAM 2) volgt de vorm onder je klik en zoekt de vier hoeken. De foto blijft in Bestanden.";
const MARK_SEEK = "Opening zoeken. De foto blijft in Bestanden.";
const MARK_OFF = "Aanduidingsmodus gestopt.";
const DETECT_MISS = "De hoeken zijn niet gevonden. Klik nu zelf de vier hoeken aan, met de klok mee.";
const CORNER_HINT = "Sleep de hoeken om de opening te corrigeren.";
const NO_PHOTOS = "Geen foto's in Bestanden van dit project.";
const NO_NUMBERED = "Nummer eerst minstens één raam op een foto.";
const EMPTY_ANNOTATIONS: PhotoAnnotation[] = [];

const RED = "rgb(242, 61, 54)";
const RED_FILL = "rgba(242, 61, 54, 0.255)";
const INK = "rgb(150, 0, 25)";
const HANDLE_HIT = 12;
/** Used only before the photo frame has been measured. fitZoom keeps a 20px margin inside the frame. */
const PHOTO_FRAME_FALLBACK_HEIGHT = 640;

type Point = { x: number; y: number };
type Shape = "auto" | "polygon";
type MarkerDrag = { kind: "label"; index: number } | { kind: "corner"; index: number; corner: number };
type DragSession = MarkerDrag & {
  photo: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  originX: number;
  originY: number;
};
type ScreenPhoto = { documentId: string; name: string; url: string; annotations: PhotoAnnotation[] };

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

function hitCorner(annotations: PhotoAnnotation[], pos: Point, sx: number, sy: number) {
  let best: { index: number; corner: number; dist: number } | null = null;
  for (let index = annotations.length - 1; index >= 0; index -= 1) {
    const points = annotations[index]?.points;
    if (!points || points.length !== 4) continue;
    for (let corner = 0; corner < 4; corner += 1) {
      const point = points[corner];
      if (!point) continue;
      const dist = (point[0] * sx - pos.x) ** 2 + (point[1] * sy - pos.y) ** 2;
      if (dist > HANDLE_HIT * HANDLE_HIT) continue;
      if (!best || dist < best.dist) best = { index, corner, dist };
    }
  }
  return best ? { index: best.index, corner: best.corner } : null;
}

function hitLabel(annotations: PhotoAnnotation[], pos: Point, sx: number, sy: number) {
  for (let index = annotations.length - 1; index >= 0; index -= 1) {
    const ann = annotations[index];
    const [labelX, labelY] = annotationCenter(ann);
    const cx = labelX * sx;
    const cy = labelY * sy;
    const radius = labelRadius(ann.number) + 5;
    if ((cx - pos.x) ** 2 + (cy - pos.y) ** 2 <= radius ** 2) return index;
  }
  return null;
}

function drawCornerHandles(
  ctx: CanvasRenderingContext2D,
  annotations: PhotoAnnotation[],
  sx: number,
  sy: number,
  dragging: MarkerDrag | null,
  selected: number | null,
) {
  annotations.forEach((ann, index) => {
    const points = ann.points;
    if (!points || points.length !== 4) return;
    points.forEach((point, corner) => {
      const active = dragging?.kind === "corner" && dragging.index === index && dragging.corner === corner;
      const radius = active ? 7 : index === selected ? 6 : 5;
      ctx.beginPath();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = RED;
      ctx.lineWidth = active ? 2.5 : 2;
      ctx.arc(point[0] * sx, point[1] * sy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  });
}

function drawMarks(
  ctx: CanvasRenderingContext2D,
  annotations: PhotoAnnotation[],
  sx: number,
  sy: number,
  polygon: PhotoPoint[],
  hover: PhotoPoint | null,
  dragging: MarkerDrag | null,
  selected: number | null,
  handles: boolean,
  showNumbers: boolean,
) {
  annotations.forEach((ann, index) => {
    const [labelX, labelY] = annotationCenter(ann);
    const center = { x: labelX * sx, y: labelY * sy };
    ctx.lineWidth = dragging?.index === index ? 2 : 1.6;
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
    if (!showNumbers) return;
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
  if (handles) drawCornerHandles(ctx, annotations, sx, sy, dragging, selected);
}

function drawPhoto(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  zoom: number,
  annotations: PhotoAnnotation[],
  polygon: PhotoPoint[],
  hover: PhotoPoint | null,
  dragging: MarkerDrag | null,
  selected: number | null,
) {
  const { width, height, sx, sy } = scaleOf(image, zoom);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  drawMarks(ctx, annotations, sx, sy, polygon, hover, dragging, selected, true, false);
}

function rasterOf(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: canvas.width, height: canvas.height, data: imageData.data };
}

/** JPEG of one site photo with its window numbers drawn on. Used by the offerte PDF preview. */
export async function renderNumberedPhotoJpeg(image: HTMLImageElement, annotations: PhotoAnnotation[]) {
  return annotatedJpeg(image, annotations);
}

async function annotatedJpeg(image: HTMLImageElement, annotations: PhotoAnnotation[]) {
  const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(image, 0, 0, width, height);
  drawMarks(ctx, annotations, width / image.naturalWidth, height / image.naturalHeight, [], null, null, null, false, true);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("jpeg");
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width, height };
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index] ?? 0);
  return btoa(binary);
}

function pdfBlob(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: "application/pdf" });
}

type WerffotoScreen = {
  photoScope: "offerte" | "projectleiding";
  id: string;
  projectNumber: string | null;
  dossierNumber: string | null;
  name: string | null;
  customer: string | null;
  floorCode: string;
  nextNumber: string;
  photos: ScreenPhoto[];
  projectNumbers?: string[];
};

export function WerffotoNumbering({
  workspace,
  returnHref = "/projectleiding/werffotos",
  returnLabel = "Ander project",
  showDossierLink = true,
}: {
  workspace: WerffotoScreen;
  returnHref?: string;
  returnLabel?: string;
  /** Renovation already shows the dossier link above every step. */
  showDossierLink?: boolean;
}) {
  const [photos, setPhotos] = useState(workspace.photos);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [floorCode, setFloorCode] = useState(workspace.floorCode || "0");
  const [nextNumberText, setNextNumberText] = useState(workspace.nextNumber || "0.1");
  const [markMode, setMarkMode] = useState(workspace.photos.length > 0);
  const [shape, setShape] = useState<Shape>("auto");
  const [manualFallback, setManualFallback] = useState(false);
  const [zooms, setZooms] = useState<Record<string, number>>({});
  const [naturals, setNaturals] = useState<Record<string, { width: number; height: number }>>({});
  const [viewports, setViewports] = useState<Record<string, { width: number; height: number }>>({});
  const [zoomFocus, setZoomFocus] = useState<string | null>(workspace.photos[0]?.documentId ?? null);
  const [selected, setSelected] = useState<number | null>(
    workspace.photos[0]?.annotations.length ? workspace.photos[0].annotations.length - 1 : null,
  );
  const [numberDraft, setNumberDraft] = useState(workspace.photos[0]?.annotations.at(-1)?.number ?? "");
  const [polygon, setPolygon] = useState<PhotoPoint[]>([]);
  const [hover, setHover] = useState<PhotoPoint | null>(null);
  const [status, setStatus] = useState(workspace.photos.length > 0 ? MARK_ON : NO_PHOTOS);
  const [notice, setNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState<MarkerDrag | null>(null);
  const [handleHover, setHandleHover] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const viewportsRef = useRef(viewports);
  const naturalsRef = useRef(naturals);
  const zoomsRef = useRef(zooms);
  const [scaledIds, setScaledIds] = useState<ReadonlySet<string>>(new Set());
  viewportsRef.current = viewports;
  const dragRef = useRef<DragSession | null>(null);
  const photosRef = useRef(photos);
  const polygonRef = useRef<PhotoPoint[]>([]);
  const seekingRef = useRef(false);

  const manual = shape === "polygon" || manualFallback;
  const active = photos[photoIndex] ?? null;
  const shownId = zoomFocus && photos.some((photo) => photo.documentId === zoomFocus)
    ? zoomFocus
    : active?.documentId ?? null;

  useEffect(() => {
    polygonRef.current = polygon;
  }, [polygon]);

  useEffect(() => {
    naturalsRef.current = naturals;
  }, [naturals]);

  useEffect(() => {
    zoomsRef.current = zooms;
  }, [zooms]);

  useEffect(() => {
    if (dragRef.current?.kind === "corner") return;
    photosRef.current = photos;
  }, [photos]);

  function frameLimit(documentId: string, image: HTMLImageElement) {
    const box = viewportsRef.current[documentId];
    const width = box && box.width >= 2 ? box.width : Math.max(1, (stackRef.current?.clientWidth ?? 720) - 16);
    const height = box && box.height >= 2 ? box.height : PHOTO_FRAME_FALLBACK_HEIGHT;
    return fitZoom(width, height, image.naturalWidth, image.naturalHeight);
  }

  function writeZoom(documentId: string, next: number) {
    const image = images.current.get(documentId);
    const capped = clampZoom(next);
    const limit = image ? frameLimit(documentId, image) : capped;
    const manual = !!image && Math.abs(capped - limit) >= 1e-6;
    setScaledIds((current) => {
      const has = current.has(documentId);
      if (manual === has) return current;
      const copy = new Set(current);
      if (manual) copy.add(documentId);
      else copy.delete(documentId);
      return copy;
    });
    setZooms((current) => (current[documentId] === capped ? current : { ...current, [documentId]: capped }));
  }

  useEffect(() => {
    const node = stackRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const documentId = target?.closest<HTMLElement>("[data-photo-id]")?.dataset.photoId;
      if (!documentId) return;
      event.preventDefault();
      setZoomFocus(documentId);
      const image = images.current.get(documentId);
      const natural = naturalsRef.current[documentId];
      const box = viewportsRef.current[documentId];
      const fitted = natural && box && box.width >= 2 && box.height >= 2
        ? fitZoom(box.width, box.height, natural.width, natural.height)
        : 1;
      const prev = zoomsRef.current[documentId] ?? fitted;
      const next = wheelZoom(prev, event.deltaY);
      const limit = image ? frameLimit(documentId, image) : next;
      const manual = !!image && Math.abs(next - limit) >= 1e-6;
      setScaledIds((scaled) => {
        const has = scaled.has(documentId);
        if (manual === has) return scaled;
        const copy = new Set(scaled);
        if (manual) copy.add(documentId);
        else copy.delete(documentId);
        return copy;
      });
      setZooms((current) => (current[documentId] === next ? current : { ...current, [documentId]: next }));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const rememberViewport = useCallback((documentId: string, size: { width: number; height: number }) => {
    if (size.width < 2 || size.height < 2) return;
    setViewports((current) => {
      const prev = current[documentId];
      // Ignore scrollbar jitter. Fitting into a frame that grows and shrinks by a scrollbar restarted the zoom.
      if (prev && Math.abs(prev.width - size.width) < 16 && Math.abs(prev.height - size.height) < 16) return current;
      return { ...current, [documentId]: size };
    });
  }, []);

  function photoZoom(documentId: string) {
    if (scaledIds.has(documentId) && zooms[documentId] != null) return zooms[documentId];
    const natural = naturals[documentId];
    const box = viewports[documentId];
    if (natural && box && box.width >= 2 && box.height >= 2) {
      return fitZoom(box.width, box.height, natural.width, natural.height);
    }
    return 1;
  }

  const shownZoom = shownId ? photoZoom(shownId) : 1;

  function rememberImage(photo: ScreenPhoto, image: HTMLImageElement) {
    images.current.set(photo.documentId, image);
    setNaturals((current) => {
      const prev = current[photo.documentId];
      if (prev && prev.width === image.naturalWidth && prev.height === image.naturalHeight) return current;
      return { ...current, [photo.documentId]: { width: image.naturalWidth, height: image.naturalHeight } };
    });
  }

  function updatePhoto(index: number, nextAnnotations: PhotoAnnotation[], selectRow: number | null) {
    setPhotoIndex(index);
    setPhotos((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, annotations: nextAnnotations } : item
    )));
    setSelected(selectRow);
    setNumberDraft(selectRow == null ? "" : nextAnnotations[selectRow]?.number ?? "");
    setDirty(true);
  }

  function placeOpening(index: number, image: HTMLImageElement, points: PhotoPoint[]) {
    const photo = photos[index];
    if (!photo) return;
    const added = addOpening({
      number: nextNumberText,
      floor: floorCode,
      width: image.naturalWidth,
      height: image.naturalHeight,
      points,
    });
    if (!added.ok) {
      setNotice(INVALID_NUMBER);
      return;
    }
    const nextAnnotations = [...photo.annotations, added.annotation];
    updatePhoto(index, nextAnnotations, nextAnnotations.length - 1);
    setNextNumberText(added.nextNumber);
    setPolygon([]);
    setHover(null);
    setManualFallback(false);
    setNotice(null);
    setStatus(`Raam ${added.annotation.number} toegevoegd en opening ingekleurd op ${photo.name}.`);
  }

  function onPointerDown(index: number, image: HTMLImageElement, event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || dragRef.current) return;
    setPhotoIndex(index);
    const photo = photos[index];
    if (!photo) return;
    setZoomFocus(photo.documentId);
    const annotations = photo.annotations;
    const pos = screenPoint(event);
    const { sx, sy } = scaleOf(image, photoZoom(photo.documentId));
    const cornerHit = hitCorner(annotations, pos, sx, sy);
    if (cornerHit) {
      const origin = annotations[cornerHit.index]?.points?.[cornerHit.corner];
      dragRef.current = {
        kind: "corner",
        index: cornerHit.index,
        corner: cornerHit.corner,
        photo: index,
        lastX: pos.x,
        lastY: pos.y,
        moved: false,
        originX: origin?.[0] ?? 0,
        originY: origin?.[1] ?? 0,
      };
      setDragging({ kind: "corner", index: cornerHit.index, corner: cornerHit.corner });
      setSelected(cornerHit.index);
      setNumberDraft(annotations[cornerHit.index]?.number ?? "");
      setHover(null);
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (markMode && manual) {
      const point = photoPoint(pos.x, pos.y, sx, sy);
      const next = [...(index === photoIndex ? polygonRef.current : []), point];
      if (next.length < 4) {
        polygonRef.current = next;
        setPolygon(next);
        return;
      }
      polygonRef.current = [];
      placeOpening(index, image, next.slice(0, 4));
      return;
    }
    if (markMode && !manual) {
      if (seekingRef.current) return;
      seekingRef.current = true;
      setStatus(MARK_SEEK);
      const [photoX, photoY] = photoPoint(pos.x, pos.y, sx, sy);
      const placeFromEdges = () => {
        const raster = rasterOf(image);
        const found = raster ? detectOpening(raster, photoX, photoY) : null;
        if (found) {
          placeOpening(index, image, found);
          return;
        }
        setManualFallback(true);
        polygonRef.current = [];
        setPolygon([]);
        setHover(null);
        setNotice(DETECT_MISS);
        setStatus(DETECT_MISS);
      };
      void suggestWerffotoOpeningAction(workspace.id, photo.documentId, photoX, photoY)
        .then((suggested) => {
          const points = suggested.points?.filter((point): point is PhotoPoint => (
            Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1])
          )).slice(0, 4);
          if (points && points.length === 4) {
            placeOpening(index, image, points);
            return;
          }
          placeFromEdges();
        })
        .catch(() => {
          placeFromEdges();
        })
        .finally(() => {
          seekingRef.current = false;
        });
      return;
    }
    const labelHit = hitLabel(annotations, pos, sx, sy);
    if (labelHit != null) {
      setSelected(labelHit);
      setNumberDraft(annotations[labelHit].number);
      return;
    }
    for (let marker = annotations.length - 1; marker >= 0; marker -= 1) {
      if (contains(openingRect(annotations[marker], sx, sy), pos)) {
        setSelected(marker);
        setNumberDraft(annotations[marker].number);
        return;
      }
    }
  }

  function onPointerMove(index: number, image: HTMLImageElement, event: React.PointerEvent<HTMLCanvasElement>) {
    const pos = screenPoint(event);
    const { sx, sy } = scaleOf(image, photoZoom(photos[index]?.documentId ?? ""));
    const drag = dragRef.current;
    if (drag?.photo === index) {
      event.preventDefault();
      if (drag.kind === "corner") {
        const [photoX, photoY] = photoPoint(pos.x, pos.y, sx, sy);
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        const currentPhotos = photosRef.current;
        const ann = currentPhotos[index]?.annotations[drag.index];
        const updated = ann ? moveOpeningCorner(ann, drag.corner, photoX, photoY, width, height) : ann;
        if (ann && updated && updated !== ann) {
          photosRef.current = currentPhotos.map((item, itemIndex) => {
            if (itemIndex !== index) return item;
            return {
              ...item,
              annotations: item.annotations.map((entry, annIndex) => (annIndex === drag.index ? updated : entry)),
            };
          });
        }
        const point = (updated ?? ann)?.points?.[drag.corner];
        drag.moved = !!point && (point[0] !== drag.originX || point[1] !== drag.originY);
        setPhotos((current) => {
          const item = current[index];
          const currentAnn = item?.annotations[drag.index];
          if (!item || !currentAnn) return current;
          const next = moveOpeningCorner(currentAnn, drag.corner, photoX, photoY, width, height);
          if (next === currentAnn) return current;
          return current.map((entry, itemIndex) => {
            if (itemIndex !== index) return entry;
            return {
              ...entry,
              annotations: entry.annotations.map((ann, annIndex) => (annIndex === drag.index ? next : ann)),
            };
          });
        });
        return;
      }
    }
    const overCorner = hitCorner(photos[index]?.annotations ?? EMPTY_ANNOTATIONS, pos, sx, sy) != null;
    setHandleHover((current) => {
      if (overCorner) return current === index ? current : index;
      if (current === index) return null;
      return current;
    });
    if (index !== photoIndex || !markMode || !manual) return;
    setHover(photoPoint(pos.x, pos.y, sx, sy));
  }

  function onPointerUp() {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(null);
    if (drag?.moved) setDirty(true);
    if (!drag?.moved) return;
    const number = photos[drag.photo]?.annotations[drag.index]?.number;
    if (!number) return;
    setStatus(drag.kind === "corner" ? `Opening ${number} bijgesteld.` : `Nummer ${number} verplaatst.`);
  }

  function onPointerLeave(index: number) {
    setHandleHover((current) => (current === index ? null : current));
  }

  function toggleMark() {
    const next = !markMode;
    setMarkMode(next);
    setPolygon([]);
    setHover(null);
    setManualFallback(false);
    setStatus(next ? (shape === "auto" ? MARK_ON : "Klik zelf de vier hoeken aan, met de klok mee.") : MARK_OFF);
  }

  function applySelected() {
    if (!active || selected == null || selected < 0 || selected >= active.annotations.length) {
      setNotice("Selecteer eerst een aangeduid raam op de foto.");
      return;
    }
    const applied = applyNumber(numberDraft);
    if (!applied.ok) {
      setNotice(INVALID_NUMBER);
      return;
    }
    const nextAnnotations = active.annotations.map((ann, index) => (
      index === selected ? { ...ann, number: applied.number } : ann
    ));
    updatePhoto(photoIndex, nextAnnotations, selected);
    setNotice(null);
    setStatus(`Raamnummer gewijzigd naar ${applied.number}; andere nummers zijn niet gewijzigd.`);
  }

  function removeMarker(index: number, marker: number) {
    const photo = photos[index];
    if (!photo || marker < 0 || marker >= photo.annotations.length) return;
    const removed = photo.annotations[marker];
    const nextAnnotations = photo.annotations.filter((_, item) => item !== marker);
    const nextRow = index === photoIndex
      ? (nextAnnotations.length === 0 ? null : Math.max(0, (selected ?? marker) - 1))
      : selected;
    updatePhoto(index, nextAnnotations, index === photoIndex ? nextRow : selected);
    setStatus(`Raam ${removed.number} verwijderd.`);
  }

  function undoLast() {
    if (!active || active.annotations.length === 0) return;
    const removed = active.annotations[active.annotations.length - 1];
    const nextAnnotations = active.annotations.slice(0, -1);
    updatePhoto(photoIndex, nextAnnotations, nextAnnotations.length ? nextAnnotations.length - 1 : null);
    setStatus(`Laatste raam ${removed.number} ongedaan gemaakt.`);
  }

  async function save() {
    setPending(true);
    const result = await saveWerffotoNumberingAction(workspace.id, {
      payload: JSON.stringify({
        floorCode,
        nextNumber: nextNumberText,
        photos: photos.map((item) => ({ documentId: item.documentId, annotations: item.annotations })),
      }),
    }, workspace.photoScope);
    setPending(false);
    if ("error" in result && result.error) {
      setNotice(result.error);
      return;
    }
    setDirty(false);
    setNotice(null);
    setStatus(`Opgeslagen bij Fotos: ${"fileName" in result ? result.fileName : ""}.`);
  }

  async function openPreview() {
    const numbered = photos.filter((photo) => photo.annotations.length > 0);
    if (numbered.length === 0) {
      setNotice(NO_NUMBERED);
      return;
    }
    try {
      const pages = [];
      for (const photo of numbered) {
        const image = images.current.get(photo.documentId);
        if (!image) throw new Error(photo.name);
        const rendered = await annotatedJpeg(image, photo.annotations);
        pages.push({ name: photo.name, ...rendered });
      }
      const bytes = await buildNumberedPhotoPdf({
        projectName: workspace.name ?? workspace.projectNumber ?? workspace.dossierNumber ?? "",
        scope: workspace.photoScope,
        pages,
      });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewBytes(bytes);
      setPreviewUrl(URL.createObjectURL(pdfBlob(bytes)));
      setNotice(null);
    } catch {
      setNotice("De PDF-preview kon niet worden gemaakt.");
    }
  }

  async function savePdf() {
    if (!previewBytes) return;
    setPending(true);
    const result = await saveWerffotoPdfAction(workspace.id, { payload: bytesToBase64(previewBytes) }, workspace.photoScope);
    setPending(false);
    if ("error" in result && result.error) {
      setNotice(result.error);
      return;
    }
    setNotice(null);
    setStatus(`PDF opgeslagen bij de bestanden: ${"fileName" in result ? result.fileName : ""}.`);
  }

  function closePreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewBytes(null);
  }

  const hint = manual
    ? "Klik zelf de vier hoeken aan, met de klok mee. Na de vierde klik staat het nummer erop."
    : "Klik in het midden van het raam. De hoeken worden gezocht. De foto blijft in Bestanden.";
  const placed = photos.flatMap((photo, photoRow) => photo.annotations.map((ann, marker) => ({
    photoRow,
    marker,
    number: ann.number,
    photoName: photo.name,
  })));

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-11.5rem)] lg:min-h-[28rem]" data-testid="werffoto-numbering" data-photo-scope={workspace.photoScope}>
      <header className="tilo-frame shrink-0 space-y-2 px-3 py-2">
        {workspace.photoScope === "offerte" && showDossierLink ? (
          <QuoteDossierLink
            dossierId={workspace.id}
            number={workspace.dossierNumber}
            testId="werffoto-dossier-link"
            pin
          />
        ) : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-base font-medium md:text-sm">
            <span aria-hidden className="h-3 w-[3px] self-center rounded-full bg-[hsl(var(--tilo))]" />
            <span>{"Werffoto's nummeren"}</span>
            {workspace.projectNumber ? (
              <Link className="tabular-nums font-semibold underline-offset-4 hover:underline" href={`/projectleiding/projecten/${workspace.id}`}>
                {workspace.projectNumber}
              </Link>
            ) : null}
            {workspace.dossierNumber && <span className="font-normal text-muted-foreground">{workspace.dossierNumber}</span>}
            {text(workspace.customer) && <span className="font-normal">{workspace.customer}</span>}
            {text(workspace.name) && <span className="font-normal text-muted-foreground">{workspace.name}</span>}
          </h1>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="werffoto-save"
              disabled={pending}
              onClick={() => void save()}
              className="inline-flex h-8 items-center rounded-full bg-[hsl(var(--tilo-deep))] px-3 text-sm text-white disabled:opacity-60"
            >
              Opslaan bij Fotos
            </button>
            <button
              type="button"
              data-testid="werffoto-pdf"
              disabled={pending}
              onClick={() => void openPreview()}
              className="inline-flex h-8 items-center rounded-full border border-border px-3 text-sm disabled:opacity-60"
            >
              Eerst de PDF bekijken
            </button>
            <span className="text-sm text-muted-foreground" data-testid="werffoto-dirty">
              {dirty ? "Nog niet opgeslagen" : "Opgeslagen"}
            </span>
            {workspace.photoScope === "offerte" ? null : (
              <Link href={returnHref} className="inline-flex min-h-11 items-center text-base underline underline-offset-4 md:min-h-8 md:text-sm">
                {returnLabel}
              </Link>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Opslaan zet het fotobestand bij Fotos. De PDF zie je eerst. Daarna kan je die bij de bestanden zetten.
        </p>
        <div>
          <h2 className="text-xs font-medium">Raamnummers</h2>
          {placed.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nog geen ramen aangeduid.</p>
          ) : (
            <ul className="mt-1 flex flex-wrap gap-1" data-testid="werffoto-markers">
              {placed.map((item) => {
                const current = item.photoRow === photoIndex && item.marker === selected;
                return (
                  <li key={`${item.photoRow}-${item.marker}`} className="flex max-w-full items-center gap-1 rounded-full border border-border py-0.5 pl-2 pr-0.5">
                    <button
                      type="button"
                      title={`${item.number} · ${item.photoName}`}
                      className={`max-w-[8.5rem] truncate text-left text-xs ${current ? "font-medium" : ""}`}
                      onClick={() => {
                        setPhotoIndex(item.photoRow);
                        setSelected(item.marker);
                        setNumberDraft(item.number);
                        setZoomFocus(photos[item.photoRow]?.documentId ?? null);
                      }}
                    >
                      {item.number}
                    </button>
                    <button
                      type="button"
                      className="shrink-0 rounded-full px-1.5 text-xs text-muted-foreground"
                      onClick={() => removeMarker(item.photoRow, item.marker)}
                    >
                      Weg
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {notice && previewUrl == null && (
          <p className="whitespace-pre-wrap text-sm text-destructive" role="alert" data-testid="werffoto-notice">{notice}</p>
        )}
        <p className="text-xs text-muted-foreground" data-testid="werffoto-status">{status}</p>
      </header>

      <div className="flex min-h-0 w-full flex-1 flex-col items-stretch gap-3 lg:flex-row">
        <section className="tilo-frame flex w-full shrink-0 flex-col gap-2 overflow-visible p-2.5 text-sm leading-snug lg:w-80 lg:self-start">
          {workspace.photoScope === "projectleiding" && (
            <div>
              <h2 className="text-sm font-medium">Raamnummers op dit project</h2>
              <p className="text-xs text-muted-foreground">Groen staat al op een foto. De andere moeten nog.</p>
              {(workspace.projectNumbers ?? []).length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">Nog geen raamnummers op dit project.</p>
              ) : (
                <ul className="mt-1 flex flex-wrap gap-1" data-testid="werffoto-project-numbers">
                  {(workspace.projectNumbers ?? []).map((number) => {
                    const onPhoto = photos.some((photo) => photo.annotations.some((ann) => ann.number.trim() === number));
                    return (
                      <li
                        key={number}
                        data-number={number}
                        data-on-photo={onPhoto ? "true" : "false"}
                        className={onPhoto
                          ? "rounded-full bg-green-600 px-2 py-0.5 text-xs font-medium text-white"
                          : "rounded-full border border-border px-2 py-0.5 text-xs"}
                      >
                        {number}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
          <div>
            <h2 className="text-sm font-medium">1. Volgend nummer</h2>
            <p className="text-xs text-muted-foreground">Dit nummer komt op het volgende raam.</p>
            <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="block text-xs" htmlFor="werffoto-next">Nummer</label>
                <input
                  id="werffoto-next"
                  data-testid="werffoto-next"
                  value={nextNumberText}
                  placeholder="0.1"
                  onChange={(event) => {
                    setNextNumberText(event.target.value);
                    setDirty(true);
                  }}
                  className="mt-0.5 h-8 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))]"
                />
              </div>
              <div>
                <label className="block text-xs" htmlFor="werffoto-floor">Verdieping</label>
                <input
                  id="werffoto-floor"
                  data-testid="werffoto-floor"
                  value={floorCode}
                  onChange={(event) => {
                    setFloorCode(event.target.value);
                    setDirty(true);
                  }}
                  className="mt-0.5 h-8 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))]"
                />
              </div>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Verdieping 0 geeft 0.1 en daarna 0.2. Een letter erachter telt op: a wordt b.</p>
          </div>
          <div>
            <h2 className="text-sm font-medium">2. Raam aanduiden</h2>
            <label className="mt-0.5 block text-xs" htmlFor="werffoto-shape">Manier</label>
            <select
              id="werffoto-shape"
              data-testid="werffoto-shape"
              value={shape}
              onChange={(event) => {
                const next = event.target.value === "polygon" ? "polygon" : "auto";
                setShape(next);
                setManualFallback(false);
                setPolygon([]);
                setHover(null);
                setStatus(next === "auto" ? MARK_ON : "Klik zelf de vier hoeken aan, met de klok mee.");
              }}
              className="mt-0.5 h-8 w-full rounded-md border border-border bg-transparent px-2 text-sm"
            >
              <option value="auto">Eén klik, hoeken worden gezocht</option>
              <option value="polygon">Zelf de vier hoeken aanklikken</option>
            </select>
            <button
              type="button"
              data-testid="werffoto-mark"
              aria-pressed={markMode}
              onClick={toggleMark}
              className={`mt-1.5 inline-flex h-8 w-full items-center justify-center rounded-full px-3 text-sm ${markMode ? "bg-[hsl(var(--tilo-deep))] text-white" : "border border-border"}`}
            >
              {markMode ? "Stop met aanduiden" : "Begin met aanduiden"}
            </button>
            <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            <p className="mt-0.5 text-xs text-muted-foreground" data-testid="werffoto-corner-hint">{CORNER_HINT}</p>
          </div>
          <div>
            <h2 className="text-sm font-medium">3. Foto groter of kleiner</h2>
            <p className="text-xs text-muted-foreground">Houd Ctrl in en draai het muiswiel op een foto. Alleen de foto onder de muis wordt groter of kleiner. Hele foto past ze weer in het vak.</p>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              <button
                type="button"
                className="rounded-full border border-border px-2.5 py-1 text-xs"
                onClick={() => {
                  if (!shownId) return;
                  writeZoom(shownId, photoZoom(shownId) / ZOOM_STEP);
                }}
              >
                Kleiner
              </button>
              <span className="min-w-12 text-center text-sm tabular-nums" data-testid="werffoto-zoom">{zoomPercent(shownZoom)}%</span>
              <button
                type="button"
                className="rounded-full border border-border px-2.5 py-1 text-xs"
                onClick={() => {
                  if (!shownId) return;
                  writeZoom(shownId, photoZoom(shownId) * ZOOM_STEP);
                }}
              >
                Groter
              </button>
              <button
                type="button"
                className="rounded-full border border-border px-2.5 py-1 text-xs"
                onClick={() => {
                  const photo = photos.find((item) => item.documentId === shownId) ?? active;
                  const image = photo ? images.current.get(photo.documentId) : undefined;
                  if (!photo || !image) return;
                  setZoomFocus(photo.documentId);
                  writeZoom(photo.documentId, frameLimit(photo.documentId, image));
                }}
              >
                Hele foto
              </button>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-medium">4. Eén nummer verbeteren</h2>
            <p className="text-xs text-muted-foreground">Klik een nummer onderaan. Alleen dat nummer verandert.</p>
            <label className="mt-1 block text-xs" htmlFor="werffoto-selected">Gekozen nummer</label>
            <input
              id="werffoto-selected"
              value={numberDraft}
              placeholder="0.1"
              onChange={(event) => setNumberDraft(event.target.value)}
              className="mt-0.5 h-8 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))]"
            />
            <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <button type="button" className="inline-flex min-h-8 items-center justify-center rounded-full border border-border px-2 py-1 text-center text-xs leading-tight" onClick={applySelected}>
                Dit nummer bewaren
              </button>
              <button type="button" className="inline-flex min-h-8 items-center justify-center rounded-full border border-border px-2 py-1 text-center text-xs leading-tight" onClick={undoLast}>
                Laatste nummer weg
              </button>
            </div>
          </div>
        </section>

        <div ref={stackRef} className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-3 lg:h-full lg:overflow-y-auto" data-testid="werffoto-photos">
          {photos.length === 0 ? (
            <section className="tilo-frame p-4 text-sm text-muted-foreground">{NO_PHOTOS}</section>
          ) : photos.map((photo, index) => (
            <SitePhoto
              key={photo.documentId}
              photo={photo}
              zoom={photoZoom(photo.documentId)}
              active={index === photoIndex}
              markMode={markMode}
              polygon={index === photoIndex ? polygon : EMPTY_POINTS}
              hover={index === photoIndex ? hover : null}
              selected={index === photoIndex ? selected : null}
              dragging={index === photoIndex ? dragging : null}
              handleHover={handleHover === index}
              onImage={(image) => rememberImage(photo, image)}
              onViewport={(size) => rememberViewport(photo.documentId, size)}
              onPointerDown={(image, event) => onPointerDown(index, image, event)}
              onPointerMove={(image, event) => onPointerMove(index, image, event)}
              onPointerUp={onPointerUp}
              onPointerLeave={() => onPointerLeave(index)}
              onError={(message) => setNotice(message)}
            />
          ))}
        </div>
      </div>

      <Dialog open={previewUrl != null} onOpenChange={(open) => { if (!open) closePreview(); }}>
        <DialogContent
          data-testid="werffoto-preview"
          className="flex h-[min(92vh,860px)] w-[min(64rem,calc(100vw-1.5rem))] max-w-none flex-col gap-3 overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle className="pr-8 text-base">Voorbeeld van de genummerde foto&apos;s</DialogTitle>
            <DialogDescription>Bekijk de genummerde foto&apos;s voor je ze bij de bestanden zet.</DialogDescription>
          </DialogHeader>
          {previewUrl ? (
            <iframe title="Voorbeeld van de genummerde foto's" src={previewUrl} className="min-h-0 w-full flex-1 bg-white" />
          ) : null}
          {notice ? (
            <p className="whitespace-pre-wrap text-sm text-destructive" role="alert" data-testid="werffoto-notice">{notice}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="werffoto-pdf-save"
              disabled={pending || !previewBytes}
              onClick={() => void savePdf()}
              className="inline-flex h-9 items-center rounded-full bg-[hsl(var(--tilo-deep))] px-4 text-sm text-white disabled:opacity-60"
            >
              Zet de PDF bij de bestanden
            </button>
            <button type="button" className="inline-flex h-9 items-center rounded-full border border-border px-4 text-sm" onClick={closePreview}>
              Sluiten
            </button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}

const EMPTY_POINTS: PhotoPoint[] = [];

function canvasCursor(markMode: boolean, dragging: MarkerDrag | null, handleHover: boolean) {
  if (dragging) return "cursor-grabbing";
  if (handleHover) return "cursor-grab";
  if (markMode) return "cursor-crosshair";
  return "cursor-default";
}

function SitePhoto({
  photo,
  zoom,
  active,
  markMode,
  polygon,
  hover,
  selected,
  dragging,
  handleHover,
  onImage,
  onViewport,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
  onError,
}: {
  photo: ScreenPhoto;
  zoom: number;
  active: boolean;
  markMode: boolean;
  polygon: PhotoPoint[];
  hover: PhotoPoint | null;
  selected: number | null;
  dragging: MarkerDrag | null;
  handleHover: boolean;
  onImage: (image: HTMLImageElement) => void;
  onViewport: (size: { width: number; height: number }) => void;
  onPointerDown: (image: HTMLImageElement, event: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (image: HTMLImageElement, event: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onError: (message: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const onViewportRef = useRef(onViewport);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const annotations = photo.annotations.length ? photo.annotations : EMPTY_ANNOTATIONS;
  onViewportRef.current = onViewport;

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const size = { width: node.clientWidth, height: node.clientHeight };
      setFrame((prev) => (prev.width === size.width && prev.height === size.height ? prev : size));
      onViewportRef.current(size);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    drawPhoto(canvas, image, zoom, annotations, polygon, hover, dragging, selected);
  }, [annotations, dragging, hover, image, polygon, selected, zoom]);

  const size = image ? displaySize(image.naturalWidth, image.naturalHeight, zoom) : null;
  const contained = !size || frame.width < 2 || (size.width <= frame.width + 1 && size.height <= frame.height + 1);
  const title = failed
    ? `Kon de foto niet laden: ${photo.name}`
    : image
      ? `${photo.name}  ·  ${image.naturalWidth} × ${image.naturalHeight} px`
      : photo.name;

  return (
    <section data-photo-id={photo.documentId} className={`tilo-frame flex h-[min(70dvh,42rem)] min-h-0 w-full shrink-0 flex-col p-2 lg:h-full ${active ? "ring-1 ring-[hsl(var(--tilo))]" : ""}`}>
      <h2 className="shrink-0 truncate text-sm font-medium">{title}</h2>
      <div ref={frameRef} className={`mt-2 h-[min(62dvh,36rem)] min-h-0 w-full flex-1 overflow-auto bg-white lg:h-auto ${contained ? "flex items-center justify-center" : ""}`}>
        <div className="relative shrink-0">
          {/* The number sits on the original pixels, so the photo is not resized by the image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.url}
            alt={photo.name}
            className={image ? "block max-w-none" : "hidden"}
            style={size ? { width: size.width, height: size.height } : undefined}
            onLoad={(event) => {
              const next = event.currentTarget;
              setImage(next);
              setFailed(false);
              onImage(next);
            }}
            onError={() => {
              setFailed(true);
              onError(`Kon de foto niet laden:\n${photo.name}`);
            }}
          />
          {image && size && (
            <canvas
              ref={canvasRef}
              data-testid="werffoto-canvas"
              className={`absolute left-0 top-0 ${canvasCursor(markMode, dragging, handleHover)}`}
              style={{ width: size.width, height: size.height }}
              onPointerDown={(event) => onPointerDown(image, event)}
              onPointerMove={(event) => onPointerMove(image, event)}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={onPointerLeave}
            />
          )}
          {image && size && (
            <PhotoNumberBadges
              naturalWidth={image.naturalWidth}
              naturalHeight={image.naturalHeight}
              displayWidth={size.width}
              displayHeight={size.height}
              marks={photo.annotations.map((annotation) => {
                const [x, y] = annotationCenter(annotation);
                return { number: annotation.number, x, y };
              })}
            />
          )}
          {!image && !failed && <p className="p-4 text-sm text-muted-foreground">Foto laden…</p>}
        </div>
      </div>
    </section>
  );
}
