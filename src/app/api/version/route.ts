import { getDb } from "@/db";
import { getDemoDate, getVersion } from "@/lib/server/core";

export const dynamic = "force-dynamic";

/** Polled by open dashboards and phones: when the version changes, they refresh. */
export async function GET() {
  const db = await getDb();
  const [version, demoDate] = await Promise.all([getVersion(db), getDemoDate(db)]);
  return Response.json({ version, demoDate }, { headers: { "Cache-Control": "no-store" } });
}
