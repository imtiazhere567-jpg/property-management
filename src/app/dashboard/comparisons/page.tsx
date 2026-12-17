import Link from "next/link";
import { ImageOff, ScanSearch } from "lucide-react";
import { getDb } from "@/db";
import { StartCheckPicker } from "@/components/condition/start-check-picker";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Avatar, Badge, Card, CardHeader, Empty, PageHeader } from "@/components/ui";
import { REPORT_STATUS } from "@/lib/condition";
import { formatDate, money, plural } from "@/lib/format";
import { listReports } from "@/lib/server/condition";
import { loadPortfolio } from "@/lib/server/portfolio";

export const metadata = { title: "Comparisons" };

export default async function ComparisonsPage({ searchParams }: PageProps<"/dashboard/comparisons">) {
  const sp = await searchParams;
  const db = await getDb();
  const [rows, p] = await Promise.all([listReports(db), loadPortfolio(db)]);
  const q = param(sp, "q");
  const status = param(sp, "status");
  const kind = param(sp, "kind");
  const settle = param(sp, "settle");
  const filtered = rows.filter(
    (r) =>
      matches(q, r.tenant.name, r.tenant.company, r.place, `#${r.report.number}`) &&
      (!status || r.report.status === status) &&
      (!kind || r.property.kind === kind) &&
      (!settle || r.report.settlement === settle),
  );
  const page = paginate(filtered, sp, 9);

  const open = rows.filter((r) => ["collecting", "compared", "disputed"].includes(r.report.status)).length;
  const waiting = rows.filter((r) => r.report.status === "sent").length;
  const charged = rows.filter((r) => r.report.status === "approved" || r.report.status === "settled").reduce((s, r) => s + r.report.totalCents, 0);
  const returned = rows
    .filter((r) => r.report.settlement)
    .reduce((s, r) => s + (r.report.settlement === "separate" ? r.report.depositCents : Math.max(0, r.report.depositCents - r.report.totalCents)), 0);

  // Current tenants who can get a move-out check: moving out first.
  const candidates = p.unitViews
    .filter((u) => u.lease && u.tenant && (u.lease.status === "active" || u.lease.status === "ending"))
    .sort((a, b) => Number(b.status === "notice") - Number(a.status === "notice") || a.place.localeCompare(b.place))
    .map((u) => ({ leaseId: u.lease!.id, label: u.tenant!.company ?? u.tenant!.name, place: u.place, moving: u.status === "notice", moveOut: u.lease!.moveOutDate ?? u.lease!.endDate, avatar: { name: u.tenant!.name, color: u.tenant!.avatarColor } }));

  return (
    <>
      <PageHeader title="Move-out comparisons" sub="Move-in photos vs move-out photos, compared by AI, approved by the tenant and settled from the deposit or paid separately." />

      <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="In progress" value={String(open)} sub="photos or your review" />
        <Stat label="Waiting for tenant" value={String(waiting)} sub="sent to their phone" />
        <Stat label="Damage charged" value={money(charged)} sub="approved by tenants" />
        <Stat label="Deposits returned" value={money(returned)} sub="after settlement" />
      </div>

      <Card aria-labelledby="start-h">
        <CardHeader id="start-h" title="Start a move-out check" sub="Pick the tenant who is leaving. Tenants who gave notice are listed first." />
        <StartCheckPicker options={candidates} />
      </Card>

      <ListToolbar
        placeholder="Search tenant, unit or check number"
        total={filtered.length}
        filters={[
          { param: "status", label: "Statuses", options: Object.entries(REPORT_STATUS).map(([value, v]) => ({ value, label: v.label })), width: "w-[210px]" },
          { param: "kind", label: "Types", options: [{ value: "house", label: "Houses" }, { value: "plaza", label: "Plazas" }, { value: "shop", label: "Shops" }], width: "w-[150px]" },
          { param: "settle", label: "Settlement", options: [{ value: "deposit", label: "From deposit" }, { value: "separate", label: "Paid separately" }], width: "w-[180px]" },
        ]}
      />

      {page.total === 0 ? (
        <Card><Empty title={rows.length ? "No comparisons match" : "No comparisons yet"}>{rows.length ? "Try a different search or clear the filters." : "Start a move-out check above."}</Empty></Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {page.rows.map((r) => {
            const st = REPORT_STATUS[r.report.status]!;
            return (
              <li key={r.report.id}>
                <Link href={`/dashboard/comparisons/${r.report.id}`} className="group block overflow-hidden rounded-[var(--radius-card)] border border-sand-200 bg-white shadow-[var(--shadow-card)] hover:border-sand-300">
                  <div className="relative aspect-[16/9] bg-sand-100">
                    {r.thumb ? <img src={r.thumb} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-espresso-500"><ImageOff size={28} aria-hidden="true" /></span>}
                    <span className="absolute top-3 left-3"><Badge tone={st.tone}>{st.label}</Badge></span>
                    <span className="absolute top-3 right-3 rounded-full bg-espresso-900/80 px-2.5 py-0.5 text-xs font-bold text-white">#{r.report.number}</span>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.tenant.name} color={r.tenant.avatarColor} size={34} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold group-hover:underline">{r.tenant.company ?? r.tenant.name}</p>
                        <p className="truncate text-[12.5px] text-espresso-500">{r.place}</p>
                      </div>
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-sand-200 pt-3 text-xs">
                      <div><dt className="text-espresso-500">Damage</dt><dd className="font-bold">{r.report.status === "collecting" ? "—" : plural(r.damageCount, "item")}</dd></div>
                      <div><dt className="text-espresso-500">Charged</dt><dd className="font-bold tabular-nums">{r.report.status === "collecting" ? "—" : money(r.report.totalCents)}</dd></div>
                      <div><dt className="text-espresso-500">Started</dt><dd className="font-bold">{formatDate(r.report.startedOn)}</dd></div>
                    </dl>
                    {r.report.settlement && <p className="mt-2 text-xs text-espresso-500">{r.report.settlement === "deposit" ? "Taken from the deposit" : "Paid separately"}</p>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination basePath="/dashboard/comparisons" sp={sp} {...page} label="comparisons" />
      {rows.length === 0 && <p className="flex items-center gap-2 text-sm text-espresso-500"><ScanSearch size={16} aria-hidden="true" /> Every comparison you run stays here, including past tenants.</p>}
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card>
      <p className="text-[13px] font-semibold text-espresso-500">{label}</p>
      <p className="font-display text-[28px] font-extrabold tabular-nums">{value}</p>
      <p className="text-xs text-espresso-500">{sub}</p>
    </Card>
  );
}
