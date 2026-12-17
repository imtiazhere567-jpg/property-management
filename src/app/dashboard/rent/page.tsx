import Link from "next/link";
import { MobileChoice } from "@/components/mobile-choice";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { RemindButton } from "@/components/dashboard/action-buttons";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Avatar, ButtonLink, Card, Empty, PageHeader, RentBadge, cx } from "@/components/ui";
import { addPeriod, formatDate, formatMonth, money, relativeDue } from "@/lib/format";
import { STATUS_LABEL, type RentStatus } from "@/lib/rent-status";
import { loadPortfolio } from "@/lib/server/portfolio";

export const metadata = { title: "Rent" };

const FILTERS: (RentStatus | "all")[] = ["all", "overdue", "partial", "due", "upcoming", "paid"];

export default async function RentPage({ searchParams }: PageProps<"/dashboard/rent">) {
  const sp = await searchParams;
  const p = await loadPortfolio();
  const period = typeof sp.period === "string" && /^\d{4}-\d{2}$/.test(sp.period) ? sp.period : p.period;
  const filter = (typeof sp.status === "string" && (FILTERS as string[]).includes(sp.status) ? sp.status : "all") as RentStatus | "all";

  const unitByLease = new Map(p.unitViews.flatMap((u) => (u.lease ? [[u.lease.id, u] as const] : [])));
  const rows = p.chargeViews
    .filter((c) => c.type === "rent" && c.period === period && unitByLease.has(c.leaseId))
    .map((c) => {
      const fees = p.chargeViews.filter((f) => f.leaseId === c.leaseId && f.type === "late_fee" && f.period === period);
      return { c, u: unitByLease.get(c.leaseId)!, feeOwed: fees.reduce((s, f) => s + f.balance, 0), feeTotal: fees.reduce((s, f) => s + f.amountCents, 0) };
    });
  const order: Record<RentStatus, number> = { overdue: 0, partial: 1, due: 2, upcoming: 3, paid: 4 };
  rows.sort((a, b) => order[a.c.status] - order[b.c.status] || b.c.balance - a.c.balance || a.u.place.localeCompare(b.u.place));
  const q = param(sp, "q");
  const property = param(sp, "property");
  const kind = param(sp, "kind");
  const searched = rows.filter(
    (r) => matches(q, r.u.tenant?.name, r.u.tenant?.company, r.u.place, r.c.invoiceNo) && (!property || r.u.propertyId === property) && (!kind || r.u.property.kind === kind),
  );
  const shown = filter === "all" ? searched : searched.filter((r) => r.c.status === filter);
  const page = paginate(shown, sp, 20);
  const count = (s: RentStatus) => searched.filter((r) => r.c.status === s).length;

  const due = rows.reduce((s, r) => s + r.c.amountCents, 0);
  const collected = rows.reduce((s, r) => s + r.c.paidCents, 0);
  const fees = rows.reduce((s, r) => s + r.feeTotal, 0);
  const owed = rows.reduce((s, r) => s + r.c.balance + r.feeOwed, 0);
  const qs = (o: { period?: string; status?: string }) => {
    // Keep search and filters; changing month or status starts again at page 1.
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && !["period", "status", "page"].includes(k)) next.set(k, v);
    const per = o.period ?? period;
    const st = o.status ?? filter;
    if (per !== p.period) next.set("period", per);
    if (st !== "all") next.set("status", st);
    const s = next.toString();
    return `/dashboard/rent${s ? `?${s}` : ""}`;
  };

  const box = (kind: string) => `/dashboard/breakdown/${kind}${period !== p.period ? `?period=${period}` : ""}`;

  return (
    <>
      <PageHeader
        title="Rent"
        sub="Every tenant's rent for the month, with its status on the demo date."
        actions={
          <div className="flex items-center gap-1 rounded-xl border border-sand-200 bg-white p-1">
            <Link href={qs({ period: addPeriod(period, -1) })} aria-label="Previous month" className="grid size-9 place-items-center rounded-lg hover:bg-sand-100"><ChevronLeft size={18} /></Link>
            <span className="min-w-36 text-center font-display font-bold">{formatMonth(period)}</span>
            <Link href={qs({ period: addPeriod(period, 1) })} aria-label="Next month" className="grid size-9 place-items-center rounded-lg hover:bg-sand-100"><ChevronRight size={18} /></Link>
          </div>
        }
      />
      <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Box href={box("expected")} label="Rent due" value={money(due)} sub={`${rows.length} tenants`} />
        <Box href={box("collected")} label="Collected" value={money(collected)} sub={`${due ? Math.round((collected / due) * 100) : 0}% of rent due`} />
        <Box href={box("owed")} label="Still owed" value={money(owed)} sub="incl. unpaid late fees" red={owed > 0} />
        <Box href={box("late-fees")} label="Late fees charged" value={money(fees)} sub="by each property's rule" />
      </div>

      <MobileChoice
        label="Filter by status"
        current={qs({ status: filter })}
        choices={FILTERS.map((f) => ({ href: qs({ status: f }), label: f === "all" ? "All statuses" : STATUS_LABEL[f], count: f === "all" ? searched.length : count(f) }))}
      />
      <div className="hidden flex-wrap gap-2 sm:flex" role="navigation" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <Link key={f} href={qs({ status: f })} aria-current={filter === f ? "page" : undefined} className={cx("flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold", filter === f ? "border-espresso-900 bg-espresso-900 text-white" : "border-sand-200 bg-white hover:bg-sand-100")}>
            {f === "all" ? "All" : STATUS_LABEL[f]}
            <span className={cx("text-xs", filter === f ? "text-sand-300" : "text-espresso-500")}>{f === "all" ? searched.length : count(f)}</span>
          </Link>
        ))}
      </div>
      <ListToolbar
        placeholder="Search tenant, business, unit or invoice no."
        total={shown.length}
        filters={[
          { param: "kind", label: "Property types", options: [{ value: "house", label: "Houses" }, { value: "plaza", label: "Plazas" }, { value: "shop", label: "Shops" }], width: "w-[180px]" },
          { param: "property", label: "Properties", options: p.props.map((x) => ({ value: x.id, label: x.name, description: x.kind })), width: "w-[230px]" },
        ]}
      />

      <Card className="m-cards-card p-0 sm:p-0">
        {page.total === 0 ? (
          <div className="p-6"><Empty title="Nothing here">{rows.length === 0 ? `No rent charges exist for ${formatMonth(period)} yet. Charges are created 10 days before each due date.` : "No tenants have this status this month."}</Empty></div>
        ) : (
          <div className="m-cards-wrap overflow-x-auto">
            <table className="m-cards w-full text-sm">
              <thead>
                <tr className="text-left text-xs tracking-wide text-espresso-500 uppercase">
                  <th className="px-5 py-3 font-semibold">Tenant</th>
                  <th className="px-3 py-3 font-semibold">Due</th>
                  <th className="px-3 py-3 text-right font-semibold">Rent</th>
                  <th className="px-3 py-3 text-right font-semibold">Paid</th>
                  <th className="px-3 py-3 text-right font-semibold">Owed</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map(({ c, u, feeOwed, feeTotal }) => (
                  <tr key={c.id} className="border-t border-sand-200">
                    <td className="px-5 py-3">
                      <Link href={`/dashboard/units/${u.id}`} className="flex items-center gap-2.5 hover:underline">
                        <Avatar name={u.tenant?.name ?? "?"} color={u.tenant?.avatarColor} size={32} />
                        <span className="min-w-0"><span className="block truncate font-semibold">{u.tenant?.company ?? u.tenant?.name}</span><span className="block truncate text-xs text-espresso-500">{u.place}</span></span>
                      </Link>
                    </td>
                    <td data-label="Due" className="px-3 py-3 whitespace-nowrap">{formatDate(c.dueDate)}<span className="block text-xs text-espresso-500">{c.invoiceNo}{c.balance > 0 ? ` · ${relativeDue(c.dueDate, p.today)}` : ""}</span></td>
                    <td data-label="Rent" className="px-3 py-3 text-right tabular-nums">{money(c.amountCents)}{feeTotal > 0 && <span className="block text-xs text-st-red">+{money(feeTotal)} late fee</span>}</td>
                    <td data-label="Paid" className="px-3 py-3 text-right tabular-nums">{money(c.paidCents)}</td>
                    <td data-label="Owed" className="px-3 py-3 text-right font-bold tabular-nums">{money(c.balance + feeOwed)}</td>
                    <td data-label="Status" className="px-3 py-3"><RentBadge status={c.status} /></td>
                    <td className="m-full px-5 py-3 empty:hidden">
                      <div className="flex justify-end gap-2 empty:hidden">
                        {c.balance > 0 && <RemindButton chargeId={c.id} />}
                        {c.balance + feeOwed > 0 && <ButtonLink href={`/dashboard/units/${u.id}`} size="sm">Log payment</ButtonLink>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Pagination basePath="/dashboard/rent" sp={sp} {...page} label="tenants" />
    </>
  );
}

/** A summary box that opens its full list in a popup. */
function Box({ href, label, value, sub, red }: { href: string; label: string; value: string; sub: string; red?: boolean }) {
  return (
    <Link href={href} className="group rounded-[var(--radius-card)] border border-sand-200 bg-white p-[22px] shadow-[var(--shadow-card)] transition-colors hover:border-sand-300">
      <p className="flex items-center justify-between text-[13px] text-espresso-500">{label}<ChevronRight size={16} aria-hidden="true" className="text-sand-300 group-hover:text-espresso-600" /></p>
      <p className={cx("font-display text-[28px] font-extrabold", red && "text-st-red")}>{value}</p>
      <p className="text-xs text-espresso-500">{sub}</p>
    </Link>
  );
}
