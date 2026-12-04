import type { PhotoPoint } from "./werffoto-numbering";

/**
 * Local opening search for one click on a site photo.
 * The desktop one-click path was never connected, and it needed OpenCV.
 * This stays in the browser: edges and a similar-colour region around the click.
 * It returns four corners, or null so the four manual clicks remain.
 */

export type Raster = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

const MAX_SIDE = 720;

export function detectOpening(raster: Raster, x: number, y: number): PhotoPoint[] | null {
  if (raster.width < 8 || raster.height < 8) return null;
  const clickX = Math.round(x);
  const clickY = Math.round(y);
  if (clickX < 0 || clickY < 0 || clickX >= raster.width || clickY >= raster.height) return null;

  const scaled = downscale(raster, MAX_SIDE);
  const sx = scaled.width / raster.width;
  const sy = scaled.height / raster.height;
  const px = Math.max(0, Math.min(scaled.width - 1, Math.round(clickX * sx)));
  const py = Math.max(0, Math.min(scaled.height - 1, Math.round(clickY * sy)));
  const gray = grayscale(scaled);
  const found = bestOpening(scaled, gray, px, py);
  if (!found) return null;
  return found.map((point) => [
    clamp(point[0] / sx, 0, raster.width - 1),
    clamp(point[1] / sy, 0, raster.height - 1),
  ]);
}

function bestOpening(raster: Raster, gray: Float32Array, px: number, py: number): PhotoPoint[] | null {
  const ray = fromEdges(raster, gray, px, py);
  let best = ray;
  let bestScore = ray ? score(ray, raster.width, raster.height) : Number.NEGATIVE_INFINITY;
  for (const delta of [16, 28, 42, 58]) {
    const mask = flood(raster, gray, px, py, delta);
    const corners = cornersFromMask(mask, raster.width, raster.height, px, py);
    if (!corners) continue;
    const next = score(corners, raster.width, raster.height);
    if (next > bestScore) {
      best = corners;
      bestScore = next;
    }
  }
  return best;
}

function fromEdges(raster: Raster, gray: Float32Array, px: number, py: number): PhotoPoint[] | null {
  const { width, height } = raster;
  const mag = sobel(gray, width, height);
  let peak = 0;
  for (let i = 0; i < mag.length; i += 1) if (mag[i] > peak) peak = mag[i];
  if (peak < 24) return null;
  const threshold = Math.max(18, peak * 0.28);
  const hits: PhotoPoint[] = [];
  const steps = 48;
  const maxDist = Math.hypot(width, height);
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    for (let t = 2; t < maxDist; t += 1) {
      const x = Math.round(px + dx * t);
      const y = Math.round(py + dy * t);
      if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) break;
      if (mag[y * width + x] >= threshold) {
        hits.push([x, y]);
        break;
      }
    }
  }
  if (hits.length < 12) return null;
  return accept(extrema(hits), width, height, px, py);
}

function flood(raster: Raster, gray: Float32Array, px: number, py: number, delta: number): Uint8Array {
  const { width, height, data } = raster;
  const mask = new Uint8Array(width * height);
  const seed = px + py * width;
  const seedGray = gray[seed];
  const so = seed * 4;
  const sr = data[so];
  const sg = data[so + 1];
  const sb = data[so + 2];
  const colourLimit = delta * 1.45;
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail] = seed;
  tail += 1;
  mask[seed] = 1;
  const maxArea = Math.floor(width * height * 0.46);
  while (head < tail && tail < maxArea) {
    const current = queue[head];
    head += 1;
    const x = current % width;
    const y = (current - x) / width;
    const neighbours = [
      x > 0 ? current - 1 : -1,
      x + 1 < width ? current + 1 : -1,
      y > 0 ? current - width : -1,
      y + 1 < height ? current + width : -1,
    ];
    for (const next of neighbours) {
      if (next < 0 || mask[next]) continue;
      if (Math.abs(gray[next] - seedGray) > delta) continue;
      const o = next * 4;
      const colour = Math.hypot(data[o] - sr, data[o + 1] - sg, data[o + 2] - sb);
      if (colour > colourLimit) continue;
      mask[next] = 1;
      queue[tail] = next;
      tail += 1;
    }
  }
  return mask;
}

function cornersFromMask(mask: Uint8Array, width: number, height: number, px: number, py: number): PhotoPoint[] | null {
  const points: PhotoPoint[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (mask[y * width + x]) points.push([x, y]);
    }
  }
  return accept(extrema(points), width, height, px, py);
}

/** Four corners of a segmentation mask. The click has to land inside the opening. */
export function openingFromMask(mask: Uint8Array, width: number, height: number, x: number, y: number): PhotoPoint[] | null {
  if (mask.length !== width * height || width < 8 || height < 8) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let index = 0; index < mask.length; index += 1) {
    if (!mask[index]) continue;
    const px = index % width;
    const py = (index - px) / width;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  if (maxX < 0) return null;
  return accept([[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]], width, height, Math.round(x), Math.round(y));
}

function extrema(points: PhotoPoint[]): PhotoPoint[] | null {
  if (points.length < 4) return null;
  let minSum = Number.POSITIVE_INFINITY;
  let maxSum = Number.NEGATIVE_INFINITY;
  let minDiff = Number.POSITIVE_INFINITY;
  let maxDiff = Number.NEGATIVE_INFINITY;
  let topLeft: PhotoPoint = points[0];
  let topRight: PhotoPoint = points[0];
  let bottomRight: PhotoPoint = points[0];
  let bottomLeft: PhotoPoint = points[0];
  for (const point of points) {
    const [x, y] = point;
    const sum = x + y;
    const diff = x - y;
    if (sum < minSum) {
      minSum = sum;
      topLeft = point;
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      topRight = point;
    }
    if (sum > maxSum) {
      maxSum = sum;
      bottomRight = point;
    }
    if (diff < minDiff) {
      minDiff = diff;
      bottomLeft = point;
    }
  }
  const corners = [topLeft, topRight, bottomRight, bottomLeft];
  for (let i = 0; i < corners.length; i += 1) {
    for (let j = i + 1; j < corners.length; j += 1) {
      const dx = corners[i][0] - corners[j][0];
      const dy = corners[i][1] - corners[j][1];
      if (dx * dx + dy * dy < 16) return null;
    }
  }
  return corners;
}

function accept(corners: PhotoPoint[] | null, width: number, height: number, px: number, py: number): PhotoPoint[] | null {
  if (!corners) return null;
  const xs = corners.map((point) => point[0]);
  const ys = corners.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const boxW = maxX - minX;
  const boxH = maxY - minY;
  if (boxW < Math.max(16, width * 0.028) || boxH < Math.max(16, height * 0.028)) return null;
  const ratio = boxW / Math.max(1, boxH);
  if (ratio < 0.14 || ratio > 7) return null;
  const area = Math.abs(polygonArea(corners));
  const total = width * height;
  if (area < total * 0.00055 || area > total * 0.42) return null;
  const edges = Number(minX <= 2) + Number(minY <= 2) + Number(maxX >= width - 3) + Number(maxY >= height - 3);
  if (edges >= 2) return null;
  if (area / Math.max(1, boxW * boxH) < 0.45) return null;
  if (!inside(corners, px, py)) return null;
  return corners;
}

function score(corners: PhotoPoint[], width: number, height: number): number {
  const xs = corners.map((point) => point[0]);
  const ys = corners.map((point) => point[1]);
  const boxW = Math.max(...xs) - Math.min(...xs);
  const boxH = Math.max(...ys) - Math.min(...ys);
  const area = Math.abs(polygonArea(corners));
  const extent = area / Math.max(1, boxW * boxH);
  const relative = Math.max(1e-6, area / (width * height));
  return extent - Math.abs(Math.log(relative / 0.075)) * 0.09;
}

function polygonArea(points: PhotoPoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

function inside(points: PhotoPoint[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    const crosses = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi;
    if (crosses) hit = !hit;
  }
  return hit;
}

function grayscale(raster: Raster): Float32Array {
  const gray = new Float32Array(raster.width * raster.height);
  for (let i = 0; i < gray.length; i += 1) {
    const o = i * 4;
    gray[i] = raster.data[o] * 0.299 + raster.data[o + 1] * 0.587 + raster.data[o + 2] * 0.114;
  }
  return gray;
}

function sobel(gray: Float32Array, width: number, height: number): Float32Array {
  const mag = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx =
        -gray[i - width - 1] + gray[i - width + 1]
        - 2 * gray[i - 1] + 2 * gray[i + 1]
        - gray[i + width - 1] + gray[i + width + 1];
      const gy =
        -gray[i - width - 1] - 2 * gray[i - width] - gray[i - width + 1]
        + gray[i + width - 1] + 2 * gray[i + width] + gray[i + width + 1];
      mag[i] = Math.hypot(gx, gy);
    }
  }
  return mag;
}

function downscale(raster: Raster, maxSide: number): Raster {
  const scale = Math.min(1, maxSide / Math.max(raster.width, raster.height));
  if (scale === 1) return raster;
  const width = Math.max(1, Math.round(raster.width * scale));
  const height = Math.max(1, Math.round(raster.height * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const sy = Math.min(raster.height - 1, Math.round(y / scale));
    for (let x = 0; x < width; x += 1) {
      const sx = Math.min(raster.width - 1, Math.round(x / scale));
      const from = (sy * raster.width + sx) * 4;
      const to = (y * width + x) * 4;
      data[to] = raster.data[from];
      data[to + 1] = raster.data[from + 1];
      data[to + 2] = raster.data[from + 2];
      data[to + 3] = 255;
    }
  }
  return { width, height, data };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
