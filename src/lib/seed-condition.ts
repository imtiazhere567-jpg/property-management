import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { charges, conditionPhotos, conditionReports, damageItems, leases, payments, units, users } from "@/db/schema";
import { SAMPLE_FINDINGS, roomsForUnit, samplePhoto } from "@/lib/condition";
import { addDays, money } from "@/lib/format";
import { demoTimestamp, notify } from "@/lib/server/core";

let seq = 0;
const id = (p: string) => `${p}seed${String(++seq).padStart(4, "0")}`;

/** Move-in photos for every current lease, and two finished move-out comparisons from earlier tenants. */
export async function seedCondition(db: DB) {
  seq = 0;
  const current = await db
    .select({ lease: leases, unit: units })
    .from(leases)
    .innerJoin(units, eq(units.id, leases.unitId))
    .where(inArray(leases.status, ["active", "ending", "sent", "upcoming"]));
  const photoRows: (typeof conditionPhotos.$inferInsert)[] = [];
  for (const { lease, unit } of current) {
    if (lease.renewedFromId) continue; // a renewal keeps the original move-in photos
    const slots = roomsForUnit(unit);
    for (const s of slots) {
      photoRows.push({ id: id("ph_"), leaseId: lease.id, phase: "move_in", room: s.room, roomLabel: s.label, url: samplePhoto(slots, s.room, "move_in")!, source: "sample", takenOn: lease.startDate });
    }
  }
  if (photoRows.length) await db.insert(conditionPhotos).values(photoRows);

  const maria = (await db.select({ lease: leases, unit: units }).from(leases).innerJoin(units, eq(units.id, leases.unitId)).where(and(eq(leases.tenantId, "u_maria"), eq(leases.status, "active"))).limit(1))[0];
  const carlos = (await db.select({ lease: leases, unit: units }).from(leases).innerJoin(units, eq(units.id, leases.unitId)).where(eq(leases.tenantId, "u_carlos")).limit(1))[0];

  let number = 1000;
  if (maria) {
    await pastTenant(db, {
      number: ++number,
      unit: maria.unit,
      tenant: { id: "u_past_brian", name: "Brian Foster", email: "brian.foster@example.com", phone: "(512) 555-0174", avatarColor: "#D9E6CF" },
      start: addDays(maria.lease.startDate, -365),
      end: addDays(maria.lease.startDate, -1),
      rentCents: Math.round(maria.lease.monthlyRentCents * 0.96 / 100) * 100,
      damageRooms: ["living", "kitchen"],
      settlement: "deposit",
    });
  }
  if (carlos) {
    await pastTenant(db, {
      number: ++number,
      unit: carlos.unit,
      tenant: { id: "u_past_nora", name: "Nora Patel", company: "Patel Print & Copy", email: "nora@patelprint.example.com", phone: "(512) 555-0161", avatarColor: "#F1DDC4" },
      start: "2023-09-01",
      end: "2026-08-31",
      rentCents: carlos.unit.marketRentCents,
      damageRooms: ["storefront"],
      settlement: "separate",
    });
  }
}

async function pastTenant(
  db: DB,
  a: {
    number: number;
    unit: typeof units.$inferSelect;
    tenant: { id: string; name: string; company?: string; email: string; phone: string; avatarColor: string };
    start: string;
    end: string;
    rentCents: number;
    damageRooms: string[];
    settlement: "deposit" | "separate";
  },
) {
  const commercial = a.unit.unitType === "shop" || a.unit.unitType === "office";
  await db.insert(users).values({ ...a.tenant, company: a.tenant.company ?? null, role: "tenant", smsOptIn: true, whatsappOptIn: false, featured: false });
  const leaseId = id("l_");
  const deposit = commercial ? a.rentCents * 2 : a.rentCents;
  await db.insert(leases).values({ id: leaseId, unitId: a.unit.id, tenantId: a.tenant.id, startDate: a.start, endDate: a.end, monthlyRentCents: a.rentCents, depositCents: deposit, dueDay: 1, status: "ended", signatureName: a.tenant.name, signedAt: demoTimestamp(addDays(a.start, -12)), sentAt: demoTimestamp(addDays(a.start, -14)) });

  const slots = roomsForUnit(a.unit);
  const outDay = addDays(a.end, 2);
  await db.insert(conditionPhotos).values(
    slots.flatMap((s) => [
      { id: id("ph_"), leaseId, phase: "move_in" as const, room: s.room, roomLabel: s.label, url: `/demo/rooms/${s.scene}-before.jpg`, source: "sample" as const, takenOn: a.start },
      { id: id("ph_"), leaseId, phase: "move_out" as const, room: s.room, roomLabel: s.label, url: `/demo/rooms/${s.scene}-${a.damageRooms.includes(s.room) || a.damageRooms.includes(s.scene!) ? "after" : "before"}.jpg`, source: "sample" as const, takenOn: outDay },
    ]),
  );

  const reportId = id("cr_");
  const items = slots
    .filter((s) => a.damageRooms.includes(s.room) || a.damageRooms.includes(s.scene!))
    .flatMap((s) => SAMPLE_FINDINGS[s.scene!].map((f) => ({ ...f, room: s.room, roomLabel: s.label })));
  const total = items.filter((i) => i.kind === "damage").reduce((t, i) => t + i.costCents, 0);
  const chargeId = id("c_");
  const respondedOn = addDays(outDay, 2);
  const settledOn = a.settlement === "deposit" ? respondedOn : addDays(respondedOn, 6);
  await db.insert(conditionReports).values({
    id: reportId,
    number: a.number,
    leaseId,
    unitId: a.unit.id,
    tenantId: a.tenant.id,
    status: "settled",
    aiStatus: "sample",
    aiNote: "Compared room by room against the move-in photos.",
    depositCents: deposit,
    totalCents: total,
    settlement: a.settlement,
    chargeId,
    startedOn: outDay,
    comparedOn: outDay,
    sentOn: addDays(outDay, 1),
    respondedOn,
    settledOn,
    createdAt: demoTimestamp(outDay),
  });
  await db.insert(damageItems).values(
    items.map((i) => ({ id: id("di_"), reportId, room: i.room, roomLabel: i.roomLabel, label: i.label, description: i.description, kind: i.kind, severity: i.severity, confidence: i.confidence, costCents: i.costCents, include: i.kind === "damage", source: "ai" as const })),
  );
  const period = respondedOn.slice(0, 7);
  await db.insert(charges).values({ id: chargeId, leaseId, type: "damage", period, description: `Move-out damage · ${a.unit.label}`, amountCents: total, paidCents: total, dueDate: respondedOn, reminderPreSent: true, reminderDueSent: true, lateNoticeSent: true, invoiceNo: `INV-${period.replace("-", "")}-09${a.number % 100}`, invoiceSentOn: respondedOn });
  await db.insert(payments).values({ id: id("p_"), chargeId, leaseId, tenantId: a.tenant.id, amountCents: total, method: a.settlement === "deposit" ? "deposit" : "cash", reference: a.settlement === "deposit" ? `Deposit · move-out check #${a.number}` : "Cash, hand delivered", receiptNo: `RF-${settledOn.replace(/-/g, "").slice(2)}-S${a.number % 100}`, paidOn: settledOn });

  const t = (await db.select().from(users).where(eq(users.id, a.tenant.id)).limit(1))[0]!;
  await notify(db, {
    to: t,
    channels: ["email"],
    template: "moveout_statement",
    subject: `Move-out check #${a.number}`,
    body: `Hi ${a.tenant.name.split(" ")[0]}, your move-out check is ready: ${items.filter((i) => i.kind === "damage").length} damage items totalling ${money(total)}, with before and after photos for each.`,
    link: `renter/moveout/${reportId}`,
    linkLabel: "Review move-out check",
    at: demoTimestamp(addDays(outDay, 1), "11:00:00"),
  });
}
