import { NextResponse } from "next/server";
import { runwareImage, toErrorResponse } from "../../lib/runware";

export const runtime = "nodejs";
export const maxDuration = 300;

type EditBody =
  | {
      prompt?: string;
      systemPrompt?: string;
      aspectRatio?: string;
      resolution?: string;
      inputImage?: { mimeType?: string; dataBase64?: string };
    }
  | null;

/**
 * Image edit endpoint (image-to-image).
 *
 * Client uploads an input image (base64) + an edit prompt.
 * We forward both to the Runware image model (Nano Banana 2) and return a base64 data URL.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as EditBody;

  const prompt = (body?.prompt ?? "").trim();
  const systemPrompt = (body?.systemPrompt ?? "").trim();
  const aspectRatio = (body?.aspectRatio ?? "3:2").trim();
  const resolution = (body?.resolution ?? "512").trim();
  const inputImageBase64 = (body?.inputImage?.dataBase64 ?? "").trim();
  const inputImageMimeType = (body?.inputImage?.mimeType ?? "image/png").trim();

  if (!prompt) {
    return NextResponse.json(
      { ok: false, error: "Missing edit prompt." },
      { status: 400 },
    );
  }

  // input image is OPTIONAL: if not provided, this endpoint will act like
  // a text-to-image generator using the editor defaults.

  const referenceImages = inputImageBase64
    ? [`data:${inputImageMimeType};base64,${inputImageBase64}`]
    : undefined;

  try {
    const outputImageDataUrl = await runwareImage({
      prompt,
      systemPrompt: systemPrompt || undefined,
      aspectRatio,
      resolution,
      referenceImages,
    });
    return NextResponse.json({ ok: true, outputImageDataUrl });
  } catch (err) {
    return toErrorResponse(err, "Edit failed");
  }
}
