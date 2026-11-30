import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { conditionPhotos } from "@/db/schema";

/** Serves an uploaded condition photo (stored as a data: URL) as a normal image. Ids are random and unguessable. */
export async function GET(_req: Request, ctx: RouteContext<"/api/photos/[id]">) {
  const { id } = await ctx.params;
  const db = await getDb();
  const row = (await db.select({ url: conditionPhotos.url }).from(conditionPhotos).where(eq(conditionPhotos.id, id)).limit(1))[0];
  if (!row) return new Response("Not found", { status: 404 });
  if (!row.url.startsWith("data:")) return Response.redirect(new URL(row.url, _req.url), 302);
  const m = /^data:([^;]+);base64,(.+)$/.exec(row.url);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2]!, "base64"), {
    headers: { "Content-Type": m[1]!, "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
