import { NextResponse } from "next/server";
import { runwareImage, toErrorResponse } from "../../lib/runware";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Image generation endpoint.
 *
 * This runs SERVER-SIDE so our Runware API key stays secret.
 * The client calls this route with recipe text and we return a data URL.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { recipe?: string; defaultPrompt?: string; aspectRatio?: string; resolution?: string }
    | null;

  const recipe = (body?.recipe ?? "").trim();
  const defaultPrompt = (body?.defaultPrompt ?? "").trim();
  const aspectRatio = body?.aspectRatio ?? "16:9";
  const imageSize = body?.resolution ?? "2K";
  const finalPrompt = [defaultPrompt, recipe].filter(Boolean).join("\n\n");

  if (!finalPrompt) {
    return NextResponse.json(
      { ok: false, error: "Missing recipe text." },
      { status: 400 },
    );
  }

  try {
    const imageDataUrl = await runwareImage({
      prompt: recipe,
      systemPrompt: defaultPrompt || undefined,
      aspectRatio,
      resolution: imageSize,
    });
    return NextResponse.json({ ok: true, imageDataUrl, finalPrompt });
  } catch (err) {
    return toErrorResponse(err, "Generation failed");
  }
}
