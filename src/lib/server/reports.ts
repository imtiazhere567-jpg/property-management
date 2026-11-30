import "server-only";
import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { charges, leases, payments, properties, units } from "@/db/schema";
import { getDemoDate } from "./core";

export type ReportRow = { month: string; propertyId: string; rent: number; lateFees: number };

/**
 * Income on a cash basis: counted on the day a payment was received.
 * Security deposits are not income and are left out.
 */
export async function buildReport(db: DB, year: number) {
  const today = await getDemoDate(db);
  const [props, pays] = await Promise.all([
    db.select().from(properties).orderBy(properties.kind, properties.name),
    db
      .select({ amount: payments.amountCents, paidOn: payments.paidOn, type: charges.type, propertyId: units.propertyId })
      .from(payments)
      .innerJoin(charges, eq(charges.id, payments.chargeId))
      .innerJoin(leases, eq(leases.id, payments.leaseId))
      .innerJoin(units, eq(units.id, leases.unitId)),
  ]);

  const lastMonth = today.startsWith(String(year)) ? Number(today.slice(5, 7)) : 12;
  const months = Array.from({ length: lastMonth }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const cells = new Map<string, ReportRow>();
  for (const p of pays) {
    const m = p.paidOn.slice(0, 7);
    if (!months.includes(m) || (p.type !== "rent" && p.type !== "late_fee")) continue;
    const key = `${m}|${p.propertyId}`;
    const r = cells.get(key) ?? { month: m, propertyId: p.propertyId, rent: 0, lateFees: 0 };
    if (p.type === "rent") r.rent += p.amount;
    else r.lateFees += p.amount;
    cells.set(key, r);
  }

  const rows = [...cells.values()];
  const sum = (list: ReportRow[]) => list.reduce((a, r) => ({ rent: a.rent + r.rent, lateFees: a.lateFees + r.lateFees }), { rent: 0, lateFees: 0 });
  const withTotal = <T extends { rent: number; lateFees: number }>(t: T) => ({ ...t, income: t.rent + t.lateFees });

  return {
    year,
    today,
    months,
    rows,
    props,
    byMonth: months.map((m) => ({ month: m, ...withTotal(sum(rows.filter((r) => r.month === m))) })),
    byProperty: props.map((p) => ({ property: p, ...withTotal(sum(rows.filter((r) => r.propertyId === p.id))) })),
    totals: withTotal(sum(rows)),
  };
}

/** One row per property per month: the format an accountant can import. */
export function reportCsv(r: Awaited<ReturnType<typeof buildReport>>, onlyMonth?: string) {
  const dollars = (c: number) => (c / 100).toFixed(2);
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [["Month", "Property", "Type", "City", "State", "Rent collected", "Late fees", "Total income"].join(",")];
  for (const m of onlyMonth ? r.months.filter((x) => x === onlyMonth) : r.months) {
    for (const p of r.props) {
      const row = r.rows.find((x) => x.month === m && x.propertyId === p.id);
      if (!row) continue;
      lines.push([m, esc(p.name), p.kind, esc(p.city), p.state, dollars(row.rent), dollars(row.lateFees), dollars(row.rent + row.lateFees)].join(","));
    }
  }
  const picked = onlyMonth ? r.rows.filter((x) => x.month === onlyMonth) : r.rows;
  const t = { rent: picked.reduce((a, x) => a + x.rent, 0), lateFees: picked.reduce((a, x) => a + x.lateFees, 0), income: 0 };
  t.income = t.rent + t.lateFees;
  lines.push(["Total", "", "", "", "", dollars(t.rent), dollars(t.lateFees), dollars(t.income)].join(","));
  return lines.join("\n") + "\n";
}
