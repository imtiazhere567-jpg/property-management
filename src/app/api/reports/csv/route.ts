import { getDb } from "@/db";
import { buildReport, reportCsv } from "@/lib/server/reports";
import { getCurrentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Income and expense report as CSV, for the owner's accountant or tax software. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "owner" && user.role !== "manager")) return new Response("Unauthorized", { status: 401 });
  const yearParam = Number(new URL(req.url).searchParams.get("year"));
  const db = await getDb();
  const year = Number.isInteger(yearParam) && yearParam > 2000 && yearParam < 2100 ? yearParam : Number((await buildReport(db, new Date().getFullYear())).today.slice(0, 4));
  const month = new URL(req.url).searchParams.get("month") ?? "";
  const csv = reportCsv(await buildReport(db, year), /^d{4}-d{2}$/.test(month) ? month : undefined);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rentflow-income-${/^d{4}-d{2}$/.test(month) ? month : year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
