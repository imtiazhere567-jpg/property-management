import "server-only";
import { cache } from "react";
import { desc, eq, inArray, ne } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import {
  activity,
  charges,
  leases,
  messages,
  payments,
  properties,
  units,
  users,
  type Charge,
  type Lease,
  type Property,
  type RenewalOffer,
  type Unit,
  type User,
} from "@/db/schema";
import { offersByLease } from "./renewals";
import { addPeriod, diffDays, periodOf } from "@/lib/format";
import { chargeStatus, type RentStatus } from "@/lib/rent-status";
import { getDemoDate } from "./core";
import { placeName } from "./rent";

export type ChargeView = Charge & { status: RentStatus; balance: number };

export type UnitView = Unit & {
  property: Property;
  place: string;
  lease: Lease | null; // current active / ending / sent agreement
  renewal: Lease | null; // signed renewal that starts after the current lease
  offer: RenewalOffer | null; // latest renewal offer on the current lease
  tenant: User | null;
  currentRent: ChargeView | null; // rent charge for the current period
  openRent: ChargeView | null; // earliest rent charge that still has a balance
  lateFees: number; // unpaid late fees, cents
  openBalance: number; // everything owed today, cents
  worstStatus: RentStatus | null;
};

/**
 * Loads the whole portfolio in a handful of queries and derives everything else in memory.
 * Fine for a demo-sized portfolio (a few hundred rows) and keeps every screen consistent.
 */
/** Cached per request: the layout, the page and an open popup share one load. */
export const loadPortfolio = cache(async (dbArg?: DB) => {
  const db = dbArg ?? (await getDb());
  const today = await getDemoDate(db);
  const period = periodOf(today);

  const [props, unitRows, leaseRows, tenantRows, chargeRows] = await Promise.all([
    db.select().from(properties).orderBy(properties.kind, properties.name),
    db.select().from(units),
    db.select().from(leases).where(ne(leases.status, "cancelled")),
    db.select().from(users).where(eq(users.role, "tenant")),
    db.select().from(charges),
  ]);

  const propById = new Map(props.map((p) => [p.id, p]));
  const tenantById = new Map(tenantRows.map((t) => [t.id, t]));
  const graceByLease = new Map<string, number>();
  const unitById = new Map(unitRows.map((u) => [u.id, u]));
  for (const l of leaseRows) {
    const u = unitById.get(l.unitId);
    if (u) graceByLease.set(l.id, propById.get(u.propertyId)?.graceDays ?? 3);
  }

  const chargeViews: ChargeView[] = chargeRows.map((c) => ({
    ...c,
    status: chargeStatus(c, graceByLease.get(c.leaseId) ?? 3, today),
    balance: c.amountCents - c.paidCents,
  }));
  const chargesByLease = new Map<string, ChargeView[]>();
  for (const c of chargeViews) {
    const list = chargesByLease.get(c.leaseId) ?? [];
    list.push(c);
    chargesByLease.set(c.leaseId, list);
  }

  const currentLeaseByUnit = new Map<string, Lease>();
  for (const l of leaseRows) {
    if (l.status === "active" || l.status === "ending" || l.status === "sent") currentLeaseByUnit.set(l.unitId, l);
  }

  const offers = await offersByLease(db);
  const unitViews: UnitView[] = unitRows.map((u) => {
    const property = propById.get(u.propertyId)!;
    const lease = currentLeaseByUnit.get(u.id) ?? null;
    const renewal = lease ? (leaseRows.find((l) => l.renewedFromId === lease.id && (l.status === "upcoming" || l.status === "active")) ?? null) : null;
    const list = lease ? [...(chargesByLease.get(lease.id) ?? []), ...(renewal ? (chargesByLease.get(renewal.id) ?? []) : [])] : [];
    const currentRent = list.find((c) => c.type === "rent" && c.period === period) ?? null;
    const owedNow = list.filter((c) => c.balance > 0 && diffDays(c.dueDate, today) <= 0);
    const order: RentStatus[] = ["overdue", "partial", "due", "upcoming", "paid"];
    const statuses = list.filter((c) => c.type === "rent" && c.balance > 0 && diffDays(c.dueDate, today) <= 7).map((c) => c.status);
    const worst = statuses.length ? order.find((s) => statuses.includes(s))! : currentRent ? currentRent.status : null;
    return {
      ...u,
      property,
      place: placeName(property, u),
      lease,
      renewal,
      offer: lease ? (offers.get(lease.id)?.[0] ?? null) : null,
      tenant: lease ? (tenantById.get(lease.tenantId) ?? null) : null,
      currentRent,
      openRent: list.filter((c) => c.type === "rent" && c.balance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null,
      lateFees: list.filter((c) => c.type === "late_fee").reduce((s, c) => s + c.balance, 0),
      openBalance: owedNow.reduce((s, c) => s + c.balance, 0),
      worstStatus: lease && lease.status !== "sent" ? worst : null,
    };
  });

  return { db, today, period, props, propById, unitViews, leaseRows, tenantById, chargeViews, chargesByLease };
});

export type Portfolio = Awaited<ReturnType<typeof loadPortfolio>>;

/** Everyone already in the system as a tenant, for "existing tenant" pickers. */
export function tenantOptions(p: Portfolio) {
  const placeByTenant = new Map(p.unitViews.filter((u) => u.tenant).map((u) => [u.tenant!.id, u.place]));
  return [...p.tenantById.values()]
    .map((t) => ({ id: t.id, name: t.name, company: t.company, phone: t.phone, email: t.email, avatarColor: t.avatarColor, place: placeByTenant.get(t.id) ?? null }))
    .sort((a, b) => (a.company ?? a.name).localeCompare(b.company ?? b.name));
}

export function occupancy(unitViews: UnitView[]) {
  const total = unitViews.length;
  const rented = unitViews.filter((u) => u.status === "rented" || u.status === "notice").length;
  return {
    total,
    rented,
    vacant: unitViews.filter((u) => u.status === "vacant").length,
    pending: unitViews.filter((u) => u.status === "agreement_sent").length,
    notice: unitViews.filter((u) => u.status === "notice").length,
    pct: total ? Math.round((rented / total) * 100) : 0,
  };
}

/** Rent due vs collected for the current month and the 5 before it. */
export function rentByMonth(p: Portfolio, months = 6) {
  const out: { period: string; due: number; collected: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const period = addPeriod(p.period, -i);
    const rent = p.chargeViews.filter((c) => c.type === "rent" && c.period === period);
    out.push({ period, due: rent.reduce((s, c) => s + c.amountCents, 0), collected: rent.reduce((s, c) => s + c.paidCents, 0) });
  }
  return out;
}

export async function recentMessages(db: DB, limit = 6, excludeRecipient?: string) {
  const rows = await db
    .select({ m: messages, u: users })
    .from(messages)
    .innerJoin(users, eq(users.id, messages.recipientId))
    .where(excludeRecipient ? ne(messages.recipientId, excludeRecipient) : undefined)
    .orderBy(desc(messages.sentAt))
    .limit(limit);
  return rows;
}

export async function ownerNotifications(db: DB, ownerId: string, limit = 12) {
  return db
    .select()
    .from(messages)
    .where(eq(messages.recipientId, ownerId))
    .orderBy(desc(messages.sentAt))
    .limit(limit)
    .then((rows) => rows.filter((m) => m.channel === "app"));
}

export async function recentActivity(db: DB, limit = 8) {
  return db.select().from(activity).orderBy(desc(activity.at)).limit(limit);
}

export async function paymentsFor(db: DB, leaseIds: string[]) {
  if (leaseIds.length === 0) return [];
  return db.select().from(payments).where(inArray(payments.leaseId, leaseIds)).orderBy(desc(payments.paidOn), desc(payments.createdAt));
}
