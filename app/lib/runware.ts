import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

/**
 * Runware image API (imageInference) with Nano Banana 2 (google:4@3).
 * Server-side only: RUNWARE_API_KEY stays secret.
 */

const RUNWARE_URL = "https://api.runware.ai/v1";
const MODEL = "google:4@3";

// Sizes Nano Banana 2 accepts, by aspect ratio: [0.5K, 1K, 2K, 4K].
const SIZES: Record<string, Record<string, [number, number]>> = {
  "1:1": { "512": [512, 512], "1K": [1024, 1024], "2K": [2048, 2048], "4K": [4096, 4096] },
  "3:2": { "512": [632, 424], "1K": [1264, 848], "2K": [2528, 1696], "4K": [5056, 3392] },
  "2:3": { "512": [424, 632], "1K": [848, 1264], "2K": [1696, 2528], "4K": [3392, 5056] },
  "4:3": { "512": [600, 448], "1K": [1200, 896], "2K": [2400, 1792], "4K": [4800, 3584] },
  "3:4": { "512": [448, 600], "1K": [896, 1200], "2K": [1792, 2400], "4K": [3584, 4800] },
  "4:5": { "512": [464, 576], "1K": [928, 1152], "2K": [1856, 2304], "4K": [3712, 4608] },
  "5:4": { "512": [576, 464], "1K": [1152, 928], "2K": [2304, 1856], "4K": [4608, 3712] },
  "9:16": { "512": [384, 688], "1K": [768, 1376], "2K": [1536, 2752], "4K": [3072, 5504] },
  "16:9": { "512": [688, 384], "1K": [1376, 768], "2K": [2752, 1536], "4K": [5504, 3072] },
};

export class RunwareError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function sizeFor(aspectRatio: string, resolution: string): [number, number] {
  const row = SIZES[aspectRatio];
  const size = row?.[resolution];
  if (!size) {
    throw new RunwareError(
      `Unsupported aspect ratio / resolution: ${aspectRatio} at ${resolution}.`,
      400,
    );
  }
  return size;
}

/** Runs one generation; returns a base64 data URL. Reference images are base64 or data URIs. */
export async function runwareImage(opts: {
  prompt: string;
  systemPrompt?: string;
  aspectRatio: string;
  resolution: string;
  referenceImages?: string[];
}): Promise<string> {
  const apiKey = process.env.RUNWARE_API_KEY;
  if (!apiKey) {
    throw new RunwareError(
      "Server misconfigured: RUNWARE_API_KEY missing. Add it to .env.local for local dev and to your hosting provider's environment variables for production.",
      500,
    );
  }

  const [width, height] = sizeFor(opts.aspectRatio, opts.resolution);

  const task: Record<string, unknown> = {
    taskType: "imageInference",
    taskUUID: randomUUID(),
    model: MODEL,
    positivePrompt: opts.prompt,
    width,
    height,
    outputType: "dataURI",
    outputFormat: "JPG", // JPG keeps the base64 response small enough for Vercel's response limit
    settings: {
      thinking: "MINIMAL",
      ...(opts.systemPrompt ? { systemPrompt: opts.systemPrompt } : {}),
    },
  };
  if (opts.referenceImages?.length) {
    task.inputs = { referenceImages: opts.referenceImages };
  }

  const res = await fetch(RUNWARE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify([task]),
  });

  const json = (await res.json().catch(() => null)) as {
    data?: Array<{ imageDataURI?: string }>;
    errors?: Array<{ message?: string; code?: string }>;
  } | null;

  if (!res.ok || json?.errors?.length) {
    const e = json?.errors?.[0];
    const message = e?.message ?? `Runware request failed (${res.status}).`;
    const status = res.status === 429 ? 429 : res.status === 401 || res.status === 403 ? 403 : res.ok ? 400 : res.status;
    throw new RunwareError(message, status);
  }

  const item = json?.data?.[0];
  if (item?.imageDataURI) return item.imageDataURI;
  throw new RunwareError(
    "Runware did not return image data. Try adjusting the prompt or image settings.",
    502,
  );
}

/** JSON error response shared by both routes, so the UI sees the same status for the same failure. */
export function toErrorResponse(err: unknown, fallback: string) {
  const message = err instanceof Error ? err.message : fallback;
  const status = err instanceof RunwareError ? err.status : 500;
  return NextResponse.json({ ok: false, error: message }, { status });
}
