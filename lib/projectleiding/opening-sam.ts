import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { openingFromMask } from "./opening-detect";
import type { PhotoPoint } from "./werffoto-numbering";

/**
 * One click, four corners, on this server.
 * X-AnyLabeling is a GPL desktop app and has no headless click API, so this
 * does not vendor that program. It runs the same kind of Segment Anything
 * click that program uses. The photo is already in Bestanden and is not sent
 * to another service. No API key.
 */
const MODEL_ID = "Xenova/slimsam-77-uniform";
const MODEL_REVISION = "5850ab45f587c112167512ffef949107115e26a0";
const MAX_SIDE = 1024;

type EncodedImage = {
  image_embeddings: unknown;
  image_positional_embeddings: unknown;
  original_sizes: [number, number][];
  reshaped_input_sizes: [number, number][];
};

type SamBundle = {
  model: {
    (inputs: Record<string, unknown>): Promise<{ iou_scores: { data: ArrayLike<number> }; pred_masks: unknown }>;
    get_image_embeddings(inputs: { pixel_values: unknown }): Promise<EncodedImage>;
  };
  processor: {
    (image: unknown, options?: { input_points?: number[][][] }): Promise<Record<string, unknown>>;
    post_process_masks(
      masks: unknown,
      originalSizes: [number, number][],
      reshapedSizes: [number, number][],
      options?: { binarize?: boolean; mask_threshold?: number },
    ): Promise<{ dims: number[]; data: ArrayLike<number> }[]>;
  };
};

const encoded = new Map<string, EncodedImage>();
let bundlePromise: Promise<SamBundle> | null = null;

function remember(key: string, value: EncodedImage) {
  if (encoded.has(key)) encoded.delete(key);
  encoded.set(key, value);
  while (encoded.size > 4) {
    const oldest = encoded.keys().next().value;
    if (oldest == null) break;
    encoded.delete(oldest);
  }
}

async function bundle(): Promise<SamBundle> {
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const { AutoProcessor, SamModel, env } = await import("@huggingface/transformers");
      env.cacheDir = join(tmpdir(), "werffoto-sam");
      const options = { dtype: "q8" as const, revision: MODEL_REVISION, device: "cpu" as const };
      const model = await SamModel.from_pretrained(MODEL_ID, options);
      const processor = await AutoProcessor.from_pretrained(MODEL_ID, { revision: MODEL_REVISION });
      return { model, processor } as unknown as SamBundle;
    })().catch((error) => {
      bundlePromise = null;
      throw error;
    });
  }
  return bundlePromise;
}

async function prepared(bytes: Buffer): Promise<{ png: Buffer; scale: number; width: number; height: number } | null> {
  try {
    const meta = await sharp(bytes, { failOn: "none" }).rotate().metadata();
    if (!meta.width || !meta.height) return null;
    const scale = Math.min(1, MAX_SIDE / Math.max(meta.width, meta.height));
    const width = Math.max(1, Math.round(meta.width * scale));
    const height = Math.max(1, Math.round(meta.height * scale));
    const png = await sharp(bytes, { failOn: "none" }).rotate().resize(width, height, { fit: "fill" }).png().toBuffer();
    return { png, scale, width, height };
  } catch {
    return null;
  }
}

function plane(mask: { dims: number[]; data: ArrayLike<number> }, index: number): Uint8Array | null {
  const height = mask.dims[mask.dims.length - 2];
  const width = mask.dims[mask.dims.length - 1];
  if (!height || !width) return null;
  const size = height * width;
  const start = index * size;
  if (start + size > mask.data.length) return null;
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) out[i] = mask.data[start + i] ? 1 : 0;
  return out;
}

/** Four corners in the original photo, or null when the model finds no opening. */
export async function segmentOpening(bytes: Buffer, x: number, y: number): Promise<PhotoPoint[] | null> {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const image = await prepared(bytes);
  if (!image) return null;
  const clickX = x * image.scale;
  const clickY = y * image.scale;
  if (clickX < 0 || clickY < 0 || clickX >= image.width || clickY >= image.height) return null;

  const { RawImage } = await import("@huggingface/transformers");
  const raw = await RawImage.fromBlob(new Blob([new Uint8Array(image.png)], { type: "image/png" }));
  const { model, processor } = await bundle();
  const key = createHash("sha1").update(image.png).digest("hex");
  let stored = encoded.get(key);
  const inputs = await processor(raw, { input_points: [[[clickX, clickY]]] });
  if (!stored) {
    const embeddings = await model.get_image_embeddings({ pixel_values: inputs.pixel_values });
    stored = {
      image_embeddings: embeddings.image_embeddings,
      image_positional_embeddings: embeddings.image_positional_embeddings,
      original_sizes: inputs.original_sizes as [number, number][],
      reshaped_input_sizes: inputs.reshaped_input_sizes as [number, number][],
    };
    remember(key, stored);
  }
  const outputs = await model({
    ...inputs,
    image_embeddings: stored.image_embeddings,
    image_positional_embeddings: stored.image_positional_embeddings,
  });
  const masks = await processor.post_process_masks(
    outputs.pred_masks,
    stored.original_sizes,
    stored.reshaped_input_sizes,
    { binarize: true, mask_threshold: 0 },
  );
  const scores = Array.from(outputs.iou_scores.data);
  const order = scores.map((score, index) => ({ score, index })).sort((a, b) => b.score - a.score);
  const mask = masks[0];
  if (!mask) return null;
  for (const item of order) {
    const binary = plane(mask, item.index);
    if (!binary) continue;
    const height = mask.dims[mask.dims.length - 2];
    const width = mask.dims[mask.dims.length - 1];
    const corners = openingFromMask(binary, width, height, clickX, clickY);
    if (!corners) continue;
    return corners.map((point) => [point[0] / image.scale, point[1] / image.scale]);
  }
  return null;
}
