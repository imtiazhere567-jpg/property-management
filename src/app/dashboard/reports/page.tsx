import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { getDb } from "@/db";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Badge, Card, CardHeader, PageHeader, cx } from "@/components/ui";
import { formatMonth, formatMonthShort, money, moneyShort } from "@/lib/format";
import { getDemoDate } from "@/lib/server/core";
import { buildReport } from "@/lib/server/reports";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/dashboard/reports">) {
  const sp = await searchParams;
  const db = await getDb();
  const thisYear = Number((await getDemoDate(db)).slice(0, 4));
  const year = Number(sp.year) >= 2020 && Number(sp.year) <= thisYear ? Number(sp.year) : thisYear;
  const r = await buildReport(db, year);
  // Month filter: narrows the totals and the property table to one month.
  const month = r.months.includes(param(sp, "month")) ? param(sp, "month") : "";
  const monthRows = month ? r.rows.filter((x) => x.month === month) : r.rows;
  const sumOf = (list: typeof r.rows) => {
    const rent = list.reduce((a, x) => a + x.rent, 0);
    const lateFees = list.reduce((a, x) => a + x.lateFees, 0);
    return { rent, lateFees, income: rent + lateFees };
  };
  const t = month ? sumOf(monthRows) : r.totals;
  const byProperty = month ? r.props.map((pr) => ({ property: pr, ...sumOf(monthRows.filter((x) => x.propertyId === pr.id)) })) : r.byProperty;
  // Start at the first month with activity, so a year that began mid-way isn't mostly empty rows.
  const first = r.byMonth.findIndex((m) => m.income);
  const months = first > 0 ? r.byMonth.slice(first) : r.byMonth;
  const axisMax = Math.max(...months.map((m) => m.income), 1);
  const active = months.filter((m) => m.income);
  const avg = active.length ? Math.round(t.income / active.length) : 0;

  const pq = param(sp, "q");
  const pkind = param(sp, "kind");
  const pstate = param(sp, "state");
  const propRows = byProperty
    .filter((x) => matches(pq, x.property.name, x.property.city) && (!pkind || x.property.kind === pkind) && (!pstate || x.property.state === pstate))
    .sort((a, b) => b.income - a.income);
  const propPage = paginate(propRows, sp, 10);

  return (
    <>
      <PageHeader
        title="Income report"
        sub="Cash basis: income counts on the day it was received. Security deposits aren't income and are left out."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-xl border border-sand-200 bg-white p-1">
              <Link href={`/dashboard/reports?year=${year - 1}`} aria-label="Previous year" className="grid size-9 place-items-center rounded-lg hover:bg-sand-100"><ChevronLeft size={18} /></Link>
              <span className="min-w-16 text-center font-display font-bold">{year}</span>
              {year < thisYear ? (
                <Link href={`/dashboard/reports?year=${year + 1}`} aria-label="Next year" className="grid size-9 place-items-center rounded-lg hover:bg-sand-100"><ChevronRight size={18} /></Link>
              ) : (
                <span className="grid size-9 place-items-center text-sand-300" aria-hidden="true"><ChevronRight size={18} /></span>
              )}
            </div>
            <a href={`/api/reports/csv?year=${year}${month ? `&month=${month}` : ""}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-terracotta-500 bg-terracotta-500 px-[18px] text-sm font-bold text-white hover:bg-terracotta-600">
              <Download size={16} aria-hidden="true" /> Export CSV for taxes
            </a>
          </>
        }
      />

      <ListToolbar
        placeholder="Search property or city"
        total={propRows.length}
        filters={[
          { param: "month", label: `All of ${year}`, options: r.months.slice().reverse().map((m) => ({ value: m, label: formatMonth(m) })), width: "w-[200px]" },
          { param: "kind", label: "Types", options: [{ value: "house", label: "Houses" }, { value: "plaza", label: "Plazas" }, { value: "shop", label: "Shops" }], width: "w-[150px]" },
          { param: "state", label: "States", options: [...new Set(r.props.map((x) => x.state))].sort().map((x) => ({ value: x, label: x })), width: "w-[140px]" },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="text-[13px] text-espresso-500">Total income</p><p className="font-display text-[28px] font-extrabold">{money(t.income)}</p><p className="text-xs text-espresso-500">{month ? formatMonth(month) : `${year}${year === thisYear ? " to date" : ""}`}</p></Card>
        <Card><p className="text-[13px] text-espresso-500">Rent collected</p><p className="font-display text-[28px] font-extrabold">{money(t.rent)}</p><p className="text-xs text-espresso-500">{money(t.lateFees)} in late fees on top</p></Card>
        {month ? (
          <Card><p className="text-[13px] text-espresso-500">Properties with income</p><p className="font-display text-[28px] font-extrabold">{monthRows.length}</p><p className="text-xs text-espresso-500">in {formatMonth(month)}</p></Card>
        ) : (
          <Card><p className="text-[13px] text-espresso-500">Average per month</p><p className="font-display text-[28px] font-extrabold">{money(avg)}</p><p className="text-xs text-espresso-500">over {active.length} months with income</p></Card>
        )}
      </div>

      <Card aria-labelledby="mon-h">
        <CardHeader id="mon-h" title="By month" sub={active.length ? `${formatMonth(months[0]!.month)} – ${formatMonth(months[months.length - 1]!.month)}` : "No income this year"} />
        <div
          role="img"
          aria-label={`Monthly income in ${year}: ${months.map((m) => `${formatMonthShort(m.month)} ${money(m.income)}`).join("; ")}`}
          className="mb-6 grid h-[200px] items-end gap-3 border-b border-sand-200 pb-px"
          style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}
        >
          {months.map((m) => (
            <div key={m.month} className="relative flex h-full flex-col items-center justify-end" aria-hidden="true">
              <span className="mb-1 text-[11px] font-semibold text-espresso-600">{m.income ? moneyShort(m.income) : ""}</span>
              <div className="w-full max-w-14 rounded-t-md bg-terracotta-500" style={{ height: `${(m.income / axisMax) * 85}%` }} title={`Income ${money(m.income)}`} />
              <span className="absolute -bottom-6 text-xs text-espresso-500">{formatMonthShort(m.month)}</span>
            </div>
          ))}
        </div>
        <div className="m-cards-wrap mt-8 overflow-x-auto">
          <table className="m-cards m-flat m-cols-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs tracking-wide text-espresso-500 uppercase">
                <th className="px-3 py-2.5 font-semibold">Month</th>
                <th className="px-3 py-2.5 text-right font-semibold">Rent</th>
                <th className="px-3 py-2.5 text-right font-semibold">Late fees</th>
                <th className="px-3 py-2.5 text-right font-semibold">Total income</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {months.map((m) => (
                <tr key={m.month} className={cx("border-t border-sand-200", !m.income && "text-espresso-500", m.month === month && "bg-terracotta-50")}>
                  <td className="px-3 py-2.5 font-semibold"><Link href={`/dashboard/reports?year=${year}&month=${m.month}`} className="hover:underline">{formatMonth(m.month)}</Link>{m.month === r.today.slice(0, 7) && <Badge tone="blue" dot={false} className="ml-2">to date</Badge>}</td>
                  <td data-label="Rent" className="px-3 py-2.5 text-right">{money(m.rent)}</td>
                  <td data-label="Late fees" className="px-3 py-2.5 text-right">{money(m.lateFees)}</td>
                  <td data-label="Total" className="px-3 py-2.5 text-right font-bold">{money(m.income)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-espresso-900 font-bold">
                <td className="px-3 py-2.5">Total {year}</td>
                <td data-label="Rent" className="px-3 py-2.5 text-right">{money(t.rent)}</td>
                <td data-label="Late fees" className="px-3 py-2.5 text-right">{money(t.lateFees)}</td>
                <td data-label="Total" className="px-3 py-2.5 text-right">{money(t.income)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-0 sm:p-0" aria-labelledby="prop-h">
        <div className="px-4 pt-4 sm:px-[22px] sm:pt-[22px]">
          <CardHeader id="prop-h" title="By property" sub={month ? `Each property's income in ${formatMonth(month)}` : "Each property's share of the year, for Schedule E"} />

        </div>
        <div className="m-cards-wrap overflow-x-auto px-4 sm:px-0">
          <table className="m-cards m-flat m-cols-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs tracking-wide text-espresso-500 uppercase">
                <th className="px-5 py-2.5 font-semibold">Property</th>
                <th className="px-3 py-2.5 text-right font-semibold">Rent</th>
                <th className="px-3 py-2.5 text-right font-semibold">Late fees</th>
                <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                <th className="w-[28%] px-5 py-2.5 font-semibold"><span className="sr-only">Share of income</span></th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {propPage.rows.map((p) => (
                <tr key={p.property.id} className="border-t border-sand-200">
                  <td className="px-5 py-2.5"><span className="font-semibold">{p.property.name}</span><span className="block text-xs text-espresso-500 capitalize">{p.property.kind} · {p.property.city}, {p.property.state}</span></td>
                  <td data-label="Rent" className="px-3 py-2.5 text-right">{money(p.rent)}</td>
                  <td data-label="Late fees" className="px-3 py-2.5 text-right">{money(p.lateFees)}</td>
                  <td data-label="Total" className="px-3 py-2.5 text-right font-bold">{money(p.income)}</td>
                  <td className="m-full px-5 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-100"><span className="block h-full rounded-full bg-terracotta-500" style={{ width: `${t.income ? (p.income / t.income) * 100 : 0}%` }} /></span>
                      <span className="w-12 text-right text-xs text-espresso-500">{t.income ? Math.round((p.income / t.income) * 100) : 0}%</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 sm:px-[22px]"><Pagination basePath="/dashboard/reports" sp={sp} {...propPage} label="properties" /></div>
      </Card>
    </>
  );
}
