import Link from "next/link";
import { inArray } from "drizzle-orm";
import {
  AlertCircle, ArrowUpRight, Building2, CalendarClock, CircleDollarSign, FileSignature, Home, KeyRound, LogOut as MoveOut, Plus, Store, TriangleAlert, Wallet,
} from "lucide-react";
import { payments } from "@/db/schema";
import { RemindButton } from "@/components/dashboard/action-buttons";
import { Avatar, Badge, ButtonLink, Card, CardHeader, PageHeader, RentBadge, cx } from "@/components/ui";
import { addDays, diffDays, formatMonth, formatMonthShort, formatShortDate, money, moneyShort, plural, relativeDue } from "@/lib/format";
import type { RentStatus } from "@/lib/rent-status";
import { loadPortfolio, occupancy, rentByMonth, type UnitView } from "@/lib/server/portfolio";

export const metadata = { title: "Overview" };

const KINDS = [
  { kind: "house", one: "house", many: "houses", icon: Home },
  { kind: "plaza", one: "plaza", many: "plazas", icon: Building2 },
  { kind: "shop", one: "shop", many: "shops", icon: Store },
] as const;

export default async function OverviewPage() {
  const p = await loadPortfolio();
  const rentedUnits = p.unitViews.filter((u) => u.lease && u.lease.status !== "sent");
  const monthRent = p.chargeViews.filter((c) => c.type === "rent" && c.period === p.period);
  const expected = monthRent.reduce((s, c) => s + c.amountCents, 0);
  const collected = monthRent.reduce((s, c) => s + c.paidCents, 0);
  const pct = expected ? Math.round((collected / expected) * 100) : 0;
  const occ = occupancy(p.unitViews);

  const byStatus = (s: RentStatus) => rentedUnits.filter((u) => (u.worstStatus ?? "upcoming") === s);
  const groups = {
    overdue: byStatus("overdue").sort((a, b) => b.openBalance - a.openBalance),
    partial: byStatus("partial"),
    due: byStatus("due"),
    paid: byStatus("paid"),
  };
  const overdueOwed = groups.overdue.reduce((s, u) => s + u.openBalance, 0);
  const lateFees = p.unitViews.reduce((s, u) => s + u.lateFees, 0);
  const soon = p.chargeViews.filter((c) => c.type === "rent" && c.balance > 0 && c.dueDate > p.today && c.dueDate <= addDays(p.today, 7));
  const soonTotal = soon.reduce((s, c) => s + c.balance, 0);

  const sent = p.unitViews.filter((u) => u.status === "agreement_sent");
  const notice = p.unitViews.filter((u) => u.status === "notice");
  const attention = [
    ...groups.overdue.map((u) => ({ u, kind: "overdue" as const })),
    ...groups.partial.map((u) => ({ u, kind: "partial" as const })),
    ...sent.map((u) => ({ u, kind: "sent" as const })),
    ...p.unitViews
      .filter((u) => u.lease?.status === "active" && u.tenant?.featured && !u.renewal && (!u.offer || u.offer.status === "discuss") && diffDays(u.lease.endDate, p.today) <= 90)
      .map((u) => ({ u, kind: "renew" as const })),
    ...notice.map((u) => ({ u, kind: "notice" as const })),
  ];

  // This month's payments, for the day-by-day timeline.
  const monthPays = monthRent.length
    ? await p.db
        .select({ amount: payments.amountCents, paidOn: payments.paidOn })
        .from(payments)
        .where(inArray(payments.chargeId, monthRent.map((c) => c.id)))
    : [];
  const timeline = buildTimeline(p.period, p.today, monthRent, monthPays, soon);

  // Expected vs collected for each property type.
  const byKind = KINDS.map((k) => {
    const units = p.unitViews.filter((u) => u.property.kind === k.kind);
    const leaseIds = new Set(units.map((u) => u.lease?.id).filter(Boolean));
    const rent = monthRent.filter((c) => leaseIds.has(c.leaseId));
    return {
      ...k,
      count: p.props.filter((x) => x.kind === k.kind).length,
      units: units.length,
      rented: units.filter((u) => u.status === "rented" || u.status === "notice").length,
      vacant: units.filter((u) => u.status === "vacant").length,
      expected: rent.reduce((s, c) => s + c.amountCents, 0),
      collected: rent.reduce((s, c) => s + c.paidCents, 0),
      late: units.filter((u) => u.worstStatus === "overdue").length,
    };
  });

  const chart = rentByMonth(p);
  const axisMax = Math.max(Math.ceil(Math.max(...chart.map((c) => c.due), 1) / 100 / 25_000) * 25_000 * 100, 1);

  return (
    <>
      <PageHeader
        title="Good morning, Sarah"
        sub={`${plural(p.props.length, "property", "properties")} · ${plural(occ.total, "unit")} · ${attention.length ? `${plural(attention.length, "thing")} need you today` : "nothing needs you today"}`}
        actions={
          <>
            <ButtonLink href="/dashboard/properties/new" variant="secondary">
              <Plus size={16} aria-hidden="true" /> Add property
            </ButtonLink>
            <ButtonLink href="/dashboard/agreements/new" variant="primary">
              <FileSignature size={16} aria-hidden="true" /> New agreement
            </ButtonLink>
          </>
        }
      />

      {/* KPIs */}
      <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Wallet} tone="brand" label={`Collected in ${formatMonthShort(p.period)}`} value={money(collected)} href="/dashboard/breakdown/collected">
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sand-100"><div className="h-full rounded-full bg-terracotta-500" style={{ width: `${Math.min(pct, 100)}%` }} /></div>
          <p className="mt-1.5 text-xs text-espresso-500"><b className="text-espresso-900">{pct}%</b> of {money(expected)} expected</p>
        </Kpi>
        <Kpi icon={CircleDollarSign} tone="blue" label="Due in the next 7 days" value={money(soonTotal)} href="/dashboard/breakdown/due-soon">
          <p className="mt-3 text-xs text-espresso-500">{plural(soon.length, "tenant")} · invoices already sent</p>
        </Kpi>
        <Kpi icon={TriangleAlert} tone="red" label="Overdue" value={money(overdueOwed)} href="/dashboard/breakdown/overdue">
          <p className="mt-3 text-xs text-espresso-500">{plural(groups.overdue.length, "tenant")} late{lateFees ? ` · incl. ${money(lateFees)} late fees` : ""}</p>
        </Kpi>
        <Kpi icon={KeyRound} tone="green" label="Occupancy" value={`${occ.pct}%`} href="/dashboard/breakdown/occupancy">
          <p className="mt-3 text-xs text-espresso-500">{occ.rented} of {occ.total} rented · {occ.vacant} vacant{occ.pending ? ` · ${occ.pending} awaiting signature` : ""}</p>
        </Kpi>
      </div>

      <div className="grid grid-cols-12 gap-5">
        {/* TIMELINE */}
        <Card className="col-span-12 xl:col-span-8" aria-labelledby="tl-h">
          <CardHeader
            id="tl-h"
            title={`${formatMonth(p.period)} collection`}
            sub="Rent due so far vs rent received, day by day"
            action={
              <div className="flex flex-wrap gap-3.5 text-xs text-espresso-500">
                <span className="flex items-center gap-1.5"><i className="inline-block h-0.5 w-4 border-t-2 border-dashed border-espresso-500" />Due so far</span>
                <span className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-[3px] bg-terracotta-500" />Collected</span>
              </div>
            }
          />
          <Timeline t={timeline} />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <MiniStat label="Due by today" value={money(timeline.dueToday)} />
            <MiniStat label="Collected by today" value={money(timeline.paidToday)} tone={timeline.paidToday >= timeline.dueToday ? "green" : undefined} />
            <MiniStat label="Gap today" value={money(Math.max(0, timeline.dueToday - timeline.paidToday))} tone={timeline.dueToday > timeline.paidToday ? "red" : "green"} />
          </div>
          {timeline.upcoming.length > 0 && (
            <div className="mt-4 border-t border-sand-200 pt-4">
              <p className="mb-2 text-xs font-bold tracking-wide text-espresso-500 uppercase">Coming up in the next 7 days</p>
              <ul className="flex flex-wrap gap-2">
                {timeline.upcoming.map((d) => (
                  <li key={d.date} className="rounded-xl bg-sand-100 px-3 py-2 text-sm">
                    <b>{formatShortDate(d.date)}</b> <span className="text-espresso-600">· {money(d.amount)} from {plural(d.count, "tenant")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        {/* BY TYPE */}
        <Card className="col-span-12 md:col-span-6 xl:col-span-4" aria-labelledby="type-h">
          <CardHeader id="type-h" title="By property type" sub={`${formatMonth(p.period)}: collected of expected`} action={<Link href="/dashboard/properties" className="text-sm font-semibold text-terracotta-700 hover:underline">All</Link>} />
          <ul className="flex flex-col gap-3">
            {byKind.map((k) => {
              const kp = k.expected ? Math.round((k.collected / k.expected) * 100) : 0;
              return (
                <li key={k.kind}>
                  <Link href={`/dashboard/properties?kind=${k.kind}`} className="block rounded-2xl border border-sand-200 p-4 hover:border-sand-300 hover:bg-sand-50">
                    <div className="flex items-center gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-terracotta-100 text-terracotta-700"><k.icon size={20} aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">{k.count} {k.count === 1 ? k.one : k.many}</span>
                        <span className="block text-[12.5px] text-espresso-500">{k.rented} of {k.units} units rented{k.vacant ? ` · ${k.vacant} vacant` : ""}</span>
                      </span>
                      <span className="text-right">
                        <b className="block font-display text-lg leading-tight font-extrabold">{moneyShort(k.collected)}</b>
                        <span className="text-xs text-espresso-500">of {moneyShort(k.expected)}</span>
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-2.5">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sand-100"><div className="h-full rounded-full bg-terracotta-500" style={{ width: `${Math.min(kp, 100)}%` }} /></div>
                      <span className="w-10 text-right text-xs font-bold">{kp}%</span>
                    </div>
                    {k.late > 0 && <p className="mt-2 text-xs font-semibold text-st-red">{plural(k.late, "unit")} overdue</p>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* ATTENTION */}
        <Card className="col-span-12 md:col-span-6 xl:col-span-4" aria-labelledby="att-h">
          <CardHeader id="att-h" title="Needs your attention" sub="Most urgent first" />
          {attention.length === 0 ? (
            <p className="text-sm text-espresso-500">All clear. Every tenant is paid up.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {attention.slice(0, 6).map(({ u, kind }) => (
                <AttentionItem key={u.id} u={u} kind={kind} today={p.today} />
              ))}
            </ul>
          )}
          {attention.length > 6 && <p className="mt-3 text-xs text-espresso-500">+{attention.length - 6} more on the Rent and Agreements pages</p>}
        </Card>

        {/* STATUS BOARD */}
        <Card className="col-span-12 xl:col-span-8" aria-labelledby="status-h">
          <CardHeader id="status-h" title="Who has paid, who owes" sub={`Every rented unit by rent status · ${formatShortDate(p.today)}`} action={<Link href="/dashboard/rent" className="text-sm font-semibold text-terracotta-700 hover:underline">Open rent</Link>} />
          <div className="grid gap-3.5 sm:grid-cols-2">
            <StatusLane title="Overdue" status="overdue" units={groups.overdue} today={p.today} />
            <StatusLane title="Partial" status="partial" units={groups.partial} today={p.today} />
            <StatusLane title="Due soon" status="due" units={groups.due} today={p.today} />
            <StatusLane title="Paid" status="paid" units={groups.paid} today={p.today} />
          </div>
        </Card>

        {/* 6 MONTHS */}
        <Card className="col-span-12 xl:col-span-8" aria-labelledby="chart-h">
          <CardHeader
            id="chart-h"
            title="Last 6 months"
            sub="Rent due vs collected, all properties"
            action={
              <div className="flex gap-3.5 text-xs text-espresso-500">
                <span className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-[3px] border border-sand-200 bg-sand-100" />Due</span>
                <span className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-[3px] bg-terracotta-500" />Collected</span>
              </div>
            }
          />
          <div
            role="img"
            aria-label={`Rent due and collected by month: ${chart.map((c) => `${formatMonthShort(c.period)} ${money(c.due)} due, ${money(c.collected)} collected`).join("; ")}`}
            className="grid h-[220px] grid-cols-[44px_1fr] gap-2.5"
          >
            <div aria-hidden="true" className="flex flex-col justify-between pb-7 text-right text-xs text-espresso-500">
              <span>{moneyShort(axisMax)}</span>
              <span>{moneyShort((axisMax * 2) / 3)}</span>
              <span>{moneyShort(axisMax / 3)}</span>
              <span>$0</span>
            </div>
            <div aria-hidden="true" className="grid grid-cols-6 items-end gap-3 pb-7 sm:gap-6" style={{ background: "linear-gradient(var(--color-sand-200) 1px, transparent 1px) 0 0 / 100% calc((100% - 28px) / 3)" }}>
              {chart.map((c) => (
                <div key={c.period} className="relative flex h-full items-end justify-center">
                  <div className="flex h-full w-full max-w-16 items-end gap-1">
                    <div className="flex-1 rounded-t-md border border-b-0 border-sand-200 bg-sand-100" style={{ height: `${(c.due / axisMax) * 100}%` }} title={`Due ${money(c.due)}`} />
                    <div className="flex-1 rounded-t-md bg-terracotta-500" style={{ height: `${(c.collected / axisMax) * 100}%` }} title={`Collected ${money(c.collected)}`} />
                  </div>
                  <span className="absolute -bottom-6 text-xs text-espresso-500">{formatMonthShort(c.period)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="col-span-12 xl:col-span-4" aria-labelledby="try-h">
          <CardHeader id="try-h" title="Try the demo" sub="Things to click, and where to watch them happen" />
          <ol className="flex list-decimal flex-col gap-2.5 pl-5 text-sm text-espresso-600 marker:font-bold marker:text-terracotta-500">
            <li>Press <b className="text-espresso-900">+1 day</b> on the demo clock: reminders, invoices and late fees go out for that day.</li>
            <li>Open the <Link href="/phone?as=u_john" className="font-semibold text-terracotta-700 underline">tenant phone as John</Link> and pay his overdue rent. This page updates on its own.</li>
            <li>Open the <Link href="/phone?as=u_carlos" className="font-semibold text-terracotta-700 underline">phone as Carlos</Link> and sign his agreement on WhatsApp.</li>
            <li>Turn reminders on or off in <Link href="/dashboard/settings" className="font-semibold text-terracotta-700 underline">Settings</Link>, then move the clock again.</li>
          </ol>
        </Card>
      </div>
    </>
  );
}

/* ---------- timeline ---------- */

type TimelineData = ReturnType<typeof buildTimeline>;

function buildTimeline(period: string, today: string, rent: { dueDate: string; amountCents: number }[], pays: { amount: number; paidOn: string }[], soon: { dueDate: string; balance: number }[]) {
  const [y, m] = period.split("-").map(Number);
  const days = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  const first = `${period}-01`;
  const todayIdx = today.startsWith(period) ? Number(today.slice(8, 10)) : today < first ? 0 : days;
  const dueBy: number[] = [];
  const paidBy: number[] = [];
  let due = 0;
  let paid = 0;
  for (let d = 1; d <= days; d++) {
    const iso = addDays(first, d - 1);
    due += rent.filter((c) => c.dueDate === iso).reduce((s, c) => s + c.amountCents, 0);
    // Early payments (made the month before) count from day 1.
    paid += pays.filter((x) => (d === 1 ? x.paidOn <= iso : x.paidOn === iso)).reduce((s, x) => s + x.amount, 0);
    dueBy.push(due);
    paidBy.push(paid);
  }
  const upcomingMap = new Map<string, { amount: number; count: number }>();
  for (const c of soon) {
    const e = upcomingMap.get(c.dueDate) ?? { amount: 0, count: 0 };
    e.amount += c.balance;
    e.count += 1;
    upcomingMap.set(c.dueDate, e);
  }
  return {
    period,
    days,
    todayIdx,
    dueBy,
    paidBy,
    total: due,
    dueToday: todayIdx ? dueBy[todayIdx - 1]! : 0,
    paidToday: todayIdx ? paidBy[todayIdx - 1]! : 0,
    upcoming: [...upcomingMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v })),
  };
}

function Timeline({ t }: { t: TimelineData }) {
  const W = 760;
  const H = 230;
  const L = 52;
  const R = 12;
  const T = 14;
  const B = 28;
  const max = Math.max(t.total, 1);
  const nice = Math.ceil(max / 100 / 10_000) * 10_000 * 100 || max;
  const x = (day: number) => L + ((day - 1) / Math.max(t.days - 1, 1)) * (W - L - R);
  const yv = (v: number) => T + (1 - v / nice) * (H - T - B);
  const shown = t.todayIdx;
  const dueStep = `M${x(1).toFixed(1)} ${yv(0).toFixed(1)} ` + t.dueBy.map((v, i) => `H${x(i + 1).toFixed(1)} V${yv(v).toFixed(1)}`).join(" ");
  const paidPts = t.paidBy.slice(0, shown).map((v, i) => `${x(i + 1).toFixed(1)},${yv(v).toFixed(1)}`);
  const area = shown ? `M${x(1)},${yv(0)} L${paidPts.join(" L")} L${x(shown)},${yv(0)} Z` : "";
  const ticks = [1, 5, 10, 15, 20, 25, t.days];
  const mShort = formatMonthShort(t.period);
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`By ${shown ? `${mShort} ${shown}` : "today"}: ${money(t.dueToday)} was due and ${money(t.paidToday)} collected, out of ${money(t.total)} for the month.`}>
        <defs>
          <linearGradient id="paidFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-terracotta-500)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--color-terracotta-500)" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={yv(nice * f)} y2={yv(nice * f)} stroke="var(--color-sand-200)" strokeWidth="1" />
            <text x={L - 8} y={yv(nice * f) + 4} textAnchor="end" fontSize="11" fill="var(--color-espresso-500)">{moneyShort(nice * f)}</text>
          </g>
        ))}
        {ticks.map((d) => (
          <text key={d} x={x(d)} y={H - 8} textAnchor={d === t.days ? "end" : d === 1 ? "start" : "middle"} fontSize="11" fill="var(--color-espresso-500)">{mShort} {d}</text>
        ))}
        {shown < t.days && <rect x={x(Math.max(shown, 1))} y={T} width={W - R - x(Math.max(shown, 1))} height={H - T - B} fill="var(--color-sand-50)" />}
        {area && <path d={area} fill="url(#paidFill)" />}
        {paidPts.length > 0 && <polyline points={paidPts.join(" ")} fill="none" stroke="var(--color-terracotta-500)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
        <path d={dueStep} fill="none" stroke="var(--color-espresso-900)" strokeWidth="2" strokeDasharray="6 4" />
        {shown > 0 && (
          <g>
            <line x1={x(shown)} x2={x(shown)} y1={T} y2={H - B} stroke="var(--color-espresso-900)" strokeWidth="1.5" />
            <circle cx={x(shown)} cy={yv(t.paidToday)} r="5.5" fill="var(--color-terracotta-500)" stroke="white" strokeWidth="2.5" />
            <rect x={Math.min(x(shown) - 30, W - R - 60)} y={T - 2} width="60" height="20" rx="10" fill="var(--color-espresso-900)" />
            <text x={Math.min(x(shown), W - R - 30)} y={T + 12} textAnchor="middle" fontSize="11" fontWeight="700" fill="white">Today</text>
          </g>
        )}
      </svg>
    </figure>
  );
}

/* ---------- pieces ---------- */

const KPI_TONE = {
  brand: "bg-terracotta-100 text-terracotta-700",
  blue: "bg-st-blue-soft text-st-blue",
  red: "bg-st-red-soft text-st-red",
  green: "bg-st-green-soft text-st-green",
};

function Kpi({ icon: Icon, tone, label, value, href, children }: { icon: typeof Wallet; tone: keyof typeof KPI_TONE; label: string; value: string; href: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="group rounded-[var(--radius-card)] border border-sand-200 bg-white p-5 shadow-[var(--shadow-card)] transition-colors hover:border-sand-300">
      <div className="flex items-center justify-between">
        <span className={cx("grid size-10 place-items-center rounded-xl", KPI_TONE[tone])}><Icon size={19} aria-hidden="true" /></span>
        <ArrowUpRight size={17} aria-hidden="true" className="text-sand-300 transition-colors group-hover:text-espresso-600" />
      </div>
      <p className="mt-4 text-[13px] font-semibold text-espresso-500">{label}</p>
      <p className="mt-0.5 font-display text-[28px] leading-tight font-extrabold tracking-[-0.02em] tabular-nums">{value}</p>
      {children}
    </Link>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: "green" | "red" }) {
  return (
    <div className="rounded-2xl bg-sand-100 px-4 py-3">
      <p className="text-xs text-espresso-500">{label}</p>
      <p className={cx("font-display text-xl font-extrabold tabular-nums", tone === "green" && "text-st-green", tone === "red" && "text-st-red")}>{value}</p>
    </div>
  );
}

function AttentionItem({ u, kind, today }: { u: UnitView; kind: "overdue" | "partial" | "sent" | "notice" | "renew"; today: string }) {
  const tone = kind === "overdue" ? "bg-st-red-soft text-st-red" : kind === "partial" || kind === "notice" ? "bg-st-amber-soft text-st-amber" : "bg-st-blue-soft text-st-blue";
  const Icon = kind === "sent" ? FileSignature : kind === "notice" ? MoveOut : kind === "renew" ? CalendarClock : AlertCircle;
  const rentCharge = u.openRent;
  const title =
    kind === "sent" ? `Awaiting signature · ${u.tenant?.name}`
    : kind === "notice" ? `${u.tenant?.name} is moving out`
    : kind === "renew" ? `${u.tenant?.name}'s lease ends in ${u.lease ? diffDays(u.lease.endDate, today) : 0} days`
    : `${u.tenant?.name} owes ${money(u.openBalance)}`;
  const sub =
    kind === "sent"
      ? `${u.place} · sent ${u.lease?.sentAt ? formatShortDate(u.lease.sentAt.toISOString().slice(0, 10)) : ""}`
      : kind === "notice"
        ? `${u.place} · moving out ${u.lease ? formatShortDate(u.lease.moveOutDate ?? u.lease.endDate) : ""}`
        : kind === "renew"
          ? `${u.place} · ${u.offer?.status === "discuss" ? "wants to talk about the offer" : "no renewal offer yet"}`
          : `${u.place} · ${rentCharge ? relativeDue(rentCharge.dueDate, today) : ""}`;
  const href = kind === "renew" ? `/dashboard/units/${u.id}#renewal` : `/dashboard/units/${u.id}`;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-sand-200 p-3">
      <span className={cx("grid size-[38px] shrink-0 place-items-center rounded-[11px]", tone)} aria-hidden="true"><Icon size={18} /></span>
      <Link href={href} className="min-w-0 flex-1 hover:underline">
        <span className="block truncate text-sm leading-tight font-bold">{title}</span>
        <span className="block truncate text-[12.5px] text-espresso-500">{sub}</span>
      </Link>
      {kind === "renew" ? (
        <ButtonLink href={href} size="sm" variant="primary">Offer</ButtonLink>
      ) : (kind === "overdue" || kind === "partial") && rentCharge && rentCharge.balance > 0 ? (
        <RemindButton chargeId={rentCharge.id} />
      ) : (
        <ButtonLink href={href} size="sm">Open</ButtonLink>
      )}
    </li>
  );
}

function StatusLane({ title, status, units, today }: { title: string; status: RentStatus; units: UnitView[]; today: string }) {
  const owed = (u: UnitView) => Math.max(u.openBalance, u.openRent?.balance ?? 0);
  const total = units.reduce((s, u) => s + (status === "paid" ? (u.currentRent?.paidCents ?? 0) : owed(u)), 0);
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-sand-100 p-3">
      <div className="flex items-center justify-between px-1 pt-0.5">
        <span className="flex items-center gap-2 text-sm font-bold">
          <RentBadge status={status} />
          <span className="sr-only">{title}</span>
        </span>
        <span className="text-xs font-semibold text-espresso-600">{units.length} · {money(total)}</span>
      </div>
      <ul className="flex max-h-[232px] flex-col gap-2 overflow-y-auto">
        {units.length === 0 && <li className="rounded-xl border border-dashed border-sand-300 px-3 py-4 text-center text-xs text-espresso-500">No tenants here</li>}
        {units.map((u) => {
          const nextOpen = status === "paid" ? u.currentRent : u.openRent;
          return (
            <li key={u.id}>
              <Link href={`/dashboard/units/${u.id}`} className="flex items-center gap-2.5 rounded-xl border border-sand-200 bg-white p-2.5 hover:border-sand-300">
                <Avatar name={u.tenant?.name ?? "?"} color={u.tenant?.avatarColor} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold">{u.tenant?.company ?? u.tenant?.name}</span>
                  <span className="block truncate text-xs text-espresso-500">{u.place}</span>
                </span>
                <span className="text-right text-xs">
                  <b className="block text-[13px]">{status === "paid" ? money(nextOpen?.paidCents ?? 0) : money(owed(u))}</b>
                  {status !== "paid" && nextOpen && <span className="text-espresso-500">{relativeDue(nextOpen.dueDate, today)}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {status === "due" && units.length > 0 && <Badge tone="gray" dot={false} className="self-start">Reminders go out automatically</Badge>}
    </div>
  );
}
