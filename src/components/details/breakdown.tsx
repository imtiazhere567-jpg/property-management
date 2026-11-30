import Link from "next/link";
import { notFound } from "next/navigation";
import { inArray } from "drizzle-orm";
import { payments } from "@/db/schema";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Avatar, Badge, Card, Empty, PageHeader, RentBadge, UnitStatusBadge } from "@/components/ui";
import { addDays, formatDate, formatMonth, money, relativeDue } from "@/lib/format";
import { loadPortfolio, type UnitView } from "@/lib/server/portfolio";

type SP = Record<string, string | string[] | undefined>;
export const BREAKDOWNS = ["collected", "expected", "owed", "late-fees", "due-soon", "overdue", "occupancy"] as const;
export type BreakdownKind = (typeof BREAKDOWNS)[number];

const METHOD: Record<string, string> = { card: "Card", ach: "Bank transfer", cash: "Cash", check: "Check", deposit: "Deposit" };

type Row = { key: string; unit: UnitView; title: string; sub: string; right: string; rightSub?: string; badge?: React.ReactNode; search: (string | null | undefined)[] };

/** The list behind a summary box (dashboard or Rent page), with search and pages. */
export async function BreakdownDetail({ kind, sp, modal = false }: { kind: string; sp: SP; modal?: boolean }) {
  if (!(BREAKDOWNS as readonly string[]).includes(kind)) notFound();
  const p = await loadPortfolio();
  const period = /^\d{4}-\d{2}$/.test(param(sp, "period")) ? param(sp, "period") : p.period;
  const unitByLease = new Map(p.unitViews.flatMap((u) => (u.lease ? [[u.lease.id, u] as const] : [])));
  const tenantName = (u: UnitView) => u.tenant?.company ?? u.tenant?.name ?? "—";
  const rent = p.chargeViews.filter((c) => c.type === "rent" && c.period === period && unitByLease.has(c.leaseId));

  let title = "";
  let sub = "";
  let total = "";
  let rows: Row[] = [];
  let extraFilter: { param: string; label: string; options: { value: string; label: string }[] } | null = null;

  if (kind === "collected") {
    const pays = rent.length ? await p.db.select().from(payments).where(inArray(payments.chargeId, rent.map((c) => c.id))) : [];
    title = `Collected · ${formatMonth(period)}`;
    total = money(pays.reduce((s, x) => s + x.amountCents, 0));
    sub = `${pays.length} payments toward ${formatMonth(period)} rent`;
    rows = pays
      .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
      .map((x) => {
        const u = unitByLease.get(x.leaseId)!;
        return { key: x.id, unit: u, title: tenantName(u), sub: `${u.place} · ${METHOD[x.method] ?? x.method} · ${x.receiptNo}`, right: money(x.amountCents), rightSub: formatDate(x.paidOn), search: [u.tenant?.name, u.tenant?.company, u.place, x.receiptNo, x.method] };
      });
    extraFilter = { param: "method", label: "Methods", options: ["card", "ach", "cash", "check"].map((m) => ({ value: m, label: METHOD[m]! })) };
    const m = param(sp, "method");
    if (m) rows = rows.filter((r) => r.sub.includes(METHOD[m] ?? "~"));
  } else if (kind === "expected" || kind === "owed") {
    const list = kind === "owed" ? rent.filter((c) => c.balance > 0 || p.chargeViews.some((f) => f.leaseId === c.leaseId && f.type === "late_fee" && f.period === period && f.balance > 0)) : rent;
    const fee = (leaseId: string) => p.chargeViews.filter((f) => f.leaseId === leaseId && f.type === "late_fee" && f.period === period).reduce((s, f) => s + f.balance, 0);
    title = kind === "owed" ? `Still owed · ${formatMonth(period)}` : `Rent due · ${formatMonth(period)}`;
    total = money(kind === "owed" ? list.reduce((s, c) => s + c.balance + fee(c.leaseId), 0) : list.reduce((s, c) => s + c.amountCents, 0));
    sub = `${list.length} tenants${kind === "owed" ? " · rent plus unpaid late fees" : ""}`;
    rows = list
      .sort((a, b) => b.balance - a.balance)
      .map((c) => {
        const u = unitByLease.get(c.leaseId)!;
        const owedHere = c.balance + fee(c.leaseId);
        return {
          key: c.id,
          unit: u,
          title: tenantName(u),
          sub: `${u.place}${c.invoiceNo ? ` · ${c.invoiceNo}` : ""} · due ${formatDate(c.dueDate)}`,
          right: money(kind === "owed" ? owedHere : c.amountCents),
          rightSub: kind === "owed" ? relativeDue(c.dueDate, p.today) : c.paidCents ? `${money(c.paidCents)} paid` : undefined,
          badge: <RentBadge status={c.status} />,
          search: [u.tenant?.name, u.tenant?.company, u.place, c.invoiceNo],
        };
      });
    extraFilter = { param: "status", label: "Statuses", options: ["overdue", "partial", "due", "upcoming", "paid"].map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) })) };
    const st = param(sp, "status");
    if (st) rows = rows.filter((r) => list.find((c) => c.id === r.key)?.status === st);
  } else if (kind === "late-fees") {
    const fees = p.chargeViews.filter((f) => f.type === "late_fee" && f.period === period && unitByLease.has(f.leaseId));
    title = `Late fees · ${formatMonth(period)}`;
    total = money(fees.reduce((s, f) => s + f.amountCents, 0));
    sub = `${fees.length} late fees charged by each property's rule`;
    rows = fees.map((f) => {
      const u = unitByLease.get(f.leaseId)!;
      return { key: f.id, unit: u, title: tenantName(u), sub: `${u.place} · charged ${formatDate(f.dueDate)}`, right: money(f.amountCents), rightSub: f.balance > 0 ? `${money(f.balance)} unpaid` : "paid", search: [u.tenant?.name, u.tenant?.company, u.place] };
    });
  } else if (kind === "due-soon") {
    const soon = p.chargeViews.filter((c) => c.type === "rent" && c.balance > 0 && c.dueDate > p.today && c.dueDate <= addDays(p.today, 7) && unitByLease.has(c.leaseId));
    title = "Due in the next 7 days";
    total = money(soon.reduce((s, c) => s + c.balance, 0));
    sub = `${soon.length} tenants · invoices already sent, reminders go out automatically`;
    rows = soon
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((c) => {
        const u = unitByLease.get(c.leaseId)!;
        return { key: c.id, unit: u, title: tenantName(u), sub: `${u.place}${c.invoiceNo ? ` · ${c.invoiceNo}` : ""}`, right: money(c.balance), rightSub: formatDate(c.dueDate), search: [u.tenant?.name, u.tenant?.company, u.place, c.invoiceNo] };
      });
  } else if (kind === "overdue") {
    const late = p.unitViews.filter((u) => u.worstStatus === "overdue").sort((a, b) => b.openBalance - a.openBalance);
    title = "Overdue";
    total = money(late.reduce((s, u) => s + u.openBalance, 0));
    sub = `${late.length} tenants past their grace period · late fees included`;
    rows = late.map((u) => ({ key: u.id, unit: u, title: tenantName(u), sub: `${u.place}${u.lateFees ? ` · ${money(u.lateFees)} late fees` : ""}`, right: money(u.openBalance), rightSub: u.openRent ? relativeDue(u.openRent.dueDate, p.today) : undefined, search: [u.tenant?.name, u.tenant?.company, u.place] }));
  } else {
    const all = p.unitViews.slice().sort((a, b) => a.place.localeCompare(b.place));
    const rented = all.filter((u) => u.status === "rented" || u.status === "notice").length;
    title = "Occupancy";
    total = `${all.length ? Math.round((rented / all.length) * 100) : 0}%`;
    sub = `${rented} of ${all.length} units rented · vacant = empty, ready for a new agreement`;
    rows = all.map((u) => ({ key: u.id, unit: u, title: u.place, sub: u.tenant ? tenantName(u) : `${u.unitType} · asking ${money(u.marketRentCents)}/mo`, right: u.lease && u.lease.status !== "sent" ? `${money(u.lease.monthlyRentCents)}/mo` : "—", badge: <UnitStatusBadge status={u.status} />, search: [u.place, u.tenant?.name, u.tenant?.company, u.property.name] }));
    extraFilter = { param: "unit", label: "Unit statuses", options: [{ value: "vacant", label: "Vacant" }, { value: "rented", label: "Rented" }, { value: "agreement_sent", label: "Agreement sent" }, { value: "notice", label: "Moving out" }] };
    const us = param(sp, "unit");
    if (us) rows = rows.filter((r) => r.unit.status === us);
  }

  const q = param(sp, "q");
  const kindF = param(sp, "kind");
  const filtered = rows.filter((r) => matches(q, ...r.search) && (!kindF || r.unit.property.kind === kindF));
  const page = paginate(filtered, sp, 10);

  return (
    <>
      {!modal && <Link href="/dashboard" className="w-max text-sm font-semibold text-terracotta-700 hover:underline">← Overview</Link>}
      <PageHeader title={title} sub={sub} actions={<span className="font-display text-[30px] font-extrabold tabular-nums">{total}</span>} />
      <ListToolbar
        placeholder="Search tenant, unit or invoice"
        total={filtered.length}
        filters={[
          { param: "kind", label: "Types", options: [{ value: "house", label: "Houses" }, { value: "plaza", label: "Plazas" }, { value: "shop", label: "Shops" }], width: "w-[150px]" },
          ...(extraFilter ? [{ ...extraFilter, width: "w-[190px]" }] : []),
        ]}
      />
      <Card className="p-0 sm:p-0">
        {page.total === 0 ? (
          <div className="p-6"><Empty title="Nothing here">Try a different search or clear the filters.</Empty></div>
        ) : (
          <ul>
            {page.rows.map((r) => (
              <li key={r.key} className="border-t border-sand-200 first:border-0">
                <Link href={`/dashboard/units/${r.unit.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-sand-50">
                  <Avatar name={r.unit.tenant?.name ?? r.unit.place} color={r.unit.tenant?.avatarColor} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{r.title}</span>
                    <span className="block truncate text-[12.5px] text-espresso-500">{r.sub}</span>
                  </span>
                  {r.badge}
                  <span className="text-right">
                    <b className="block text-sm tabular-nums">{r.right}</b>
                    {r.rightSub && <span className="text-xs text-espresso-500">{r.rightSub}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Pagination basePath={`/dashboard/breakdown/${kind}`} sp={sp} {...page} label="rows" />
      {period !== p.period && <Badge tone="blue" dot={false} className="self-start">{formatMonth(period)}</Badge>}
    </>
  );
}
