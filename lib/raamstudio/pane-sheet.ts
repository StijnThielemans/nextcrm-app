/**
 * Sheet size for one grondplan in the step-2 pane.
 * Zoom 1 is the largest size that still shows the whole plan.
 * A missing frame size does not collapse the sheet to a pixel.
 */
export function paneSheetSize(
  frameWidth: number,
  frameHeight: number,
  aspect: number | null,
  zoom: number,
  pad = 16,
): { width: number; height: number } {
  const innerWidth = Math.max(1, frameWidth - pad * 2);
  const innerHeight = Math.max(1, frameHeight - pad * 2);
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const canFit = frameWidth > pad * 2 && frameHeight > pad * 2 && aspect != null && aspect > 0;
  const containWidth = canFit ? Math.min(innerWidth, innerHeight * aspect) : innerWidth;
  const width = containWidth * safeZoom;
  const height = aspect != null && aspect > 0 ? width / aspect : width;
  return { width, height };
}
