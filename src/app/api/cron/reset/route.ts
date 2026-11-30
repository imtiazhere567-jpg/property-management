import { getDb } from "@/db";
import { resetDemo } from "@/lib/seed";

export const dynamic = "force-dynamic";

/**
 * Nightly reset (see vercel.json), so every visitor starts from the same demo story.
 * Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  await resetDemo(await getDb());
  return Response.json({ ok: true, resetAt: new Date().toISOString() });
}
