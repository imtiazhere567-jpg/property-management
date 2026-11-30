import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { SAMPLE_FINDINGS, type Scene } from "@/lib/condition";

export const AI_MODEL = "claude-opus-5-5";

export type RoomPair = { room: string; label: string; scene?: Scene; before: string; after: string };
export type Finding = {
  room: string;
  label: string;
  description: string;
  kind: "damage" | "wear";
  severity: "minor" | "moderate" | "major";
  confidence: number;
  costCents: number;
};
export type CompareResult = { status: "done" | "sample" | "unavailable" | "failed"; model: string | null; note: string; findings: Finding[] };

const FindingSchema = z.object({
  room: z.string().describe("The room key exactly as given, e.g. kitchen"),
  label: z.string().describe("Short name of the issue, e.g. Hole in drywall"),
  description: z.string().describe("Where it is and what it looks like, one or two sentences"),
  kind: z.enum(["damage", "wear"]).describe("damage = beyond normal wear and tear; wear = normal wear and tear"),
  severity: z.enum(["minor", "moderate", "major"]),
  confidence: z.number().int().describe("0-100"),
  estimated_cost_usd: z.number().describe("Typical US repair cost in dollars; 0 for normal wear"),
});
const ResultSchema = z.object({ findings: z.array(FindingSchema), summary: z.string() });

type ImageSource = { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp"; data: string };

/** Loads a stored photo: a data: URL from an upload, or a demo file in /public. */
async function loadImage(url: string): Promise<ImageSource | null> {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(url);
  if (m) return { type: "base64", media_type: m[1] as ImageSource["media_type"], data: m[2]! };
  if (url.startsWith("/demo/rooms/") && !url.includes("..")) {
    const buf = await readFile(path.join(process.cwd(), "public", url));
    return { type: "base64", media_type: "image/jpeg", data: buf.toString("base64") };
  }
  return null;
}

const isSample = (url: string) => url.startsWith("/demo/rooms/");

/** What the demo photos really show, for running without an API key. */
function sampleFindings(pairs: RoomPair[]): Finding[] {
  return pairs.flatMap((p) =>
    p.scene && p.after.endsWith("-after.jpg")
      ? SAMPLE_FINDINGS[p.scene].map((f) => ({ room: p.room, label: f.label, description: f.description, kind: f.kind, severity: f.severity, confidence: f.confidence, costCents: f.costCents }))
      : [],
  );
}

/**
 * Compares each room's move-in and move-out photo with Claude and returns the differences.
 * Without ANTHROPIC_API_KEY the demo photos still get their known findings; uploaded photos then need a manual review.
 */
export async function comparePhotos(pairs: RoomPair[]): Promise<CompareResult> {
  if (pairs.length === 0) return { status: "unavailable", model: null, note: "No rooms have both a move-in and a move-out photo.", findings: [] };
  const allSample = pairs.every((p) => isSample(p.before) && isSample(p.after));

  if (!process.env.ANTHROPIC_API_KEY) {
    if (allSample) return { status: "sample", model: null, note: "Demo mode: these are the known differences in the sample photos. Add an ANTHROPIC_API_KEY to compare real photos with AI.", findings: sampleFindings(pairs) };
    const sample = sampleFindings(pairs.filter((p) => isSample(p.before) && isSample(p.after)));
    return { status: "unavailable", model: null, note: "AI comparison needs an ANTHROPIC_API_KEY. Review the uploaded photos side by side and add any damage yourself.", findings: sample };
  }

  try {
    const content: Anthropic.ContentBlockParam[] = [
      {
        type: "text",
        text:
          "You are inspecting a US rental at move-out for the landlord. For each room you get the MOVE-IN photo (condition the tenant accepted when signing) and the MOVE-OUT photo. " +
          "List every visible difference that appeared between the two photos. Mark each as damage (beyond normal wear and tear, chargeable to the deposit) or wear (normal wear and tear, not chargeable under most state laws: light scuffs, small nail holes, faded paint, minor carpet wear). " +
          "Only report what you can actually see in the move-out photo that is not in the move-in photo. Ignore differences in lighting, exposure or camera angle. If a room has no new issues, report nothing for it. " +
          "Estimate a typical US repair cost for damage items and use 0 for wear.",
      },
    ];
    for (const p of pairs) {
      const [before, after] = await Promise.all([loadImage(p.before), loadImage(p.after)]);
      if (!before || !after) continue;
      content.push(
        { type: "text", text: `Room "${p.room}" (${p.label}). MOVE-IN photo:` },
        { type: "image", source: before },
        { type: "text", text: `Room "${p.room}" (${p.label}). MOVE-OUT photo:` },
        { type: "image", source: after },
      );
    }

    const client = new Anthropic();
    const response = await client.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      messages: [{ role: "user", content }],
      output_config: { format: zodOutputFormat(ResultSchema) },
    });
    const out = response.parsed_output;
    if (!out) throw new Error(`No structured result (stop reason: ${response.stop_reason})`);
    const rooms = new Set(pairs.map((p) => p.room));
    return {
      status: "done",
      model: AI_MODEL,
      note: out.summary,
      findings: out.findings
        .filter((f) => rooms.has(f.room))
        .map((f) => ({
          room: f.room,
          label: f.label,
          description: f.description,
          kind: f.kind,
          severity: f.severity,
          confidence: Math.max(0, Math.min(100, Math.round(f.confidence))),
          costCents: f.kind === "wear" ? 0 : Math.max(0, Math.round(f.estimated_cost_usd * 100)),
        })),
    };
  } catch (e) {
    console.error("AI comparison failed", e);
    if (allSample) return { status: "sample", model: null, note: `The AI call failed (${(e as Error).message}). Showing the known differences in the sample photos instead.`, findings: sampleFindings(pairs) };
    return { status: "failed", model: AI_MODEL, note: `The AI comparison failed: ${(e as Error).message}. Review the photos and add damage yourself, or try again.`, findings: [] };
  }
}
