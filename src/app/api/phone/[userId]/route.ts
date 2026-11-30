import { getDb } from "@/db";
import { getPhoneData } from "@/lib/server/phone-data";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: RouteContext<"/api/phone/[userId]">) {
  const { userId } = await ctx.params;
  const data = await getPhoneData(await getDb(), userId);
  if (!data) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
