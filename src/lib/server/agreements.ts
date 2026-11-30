import "server-only";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { charges, leases, properties, units, users } from "@/db/schema";
import { formatDate, formatLongDate, money } from "@/lib/format";
import { bumpVersion, demoTimestamp, getDemoDate, logActivity, newId, notify, prettyLink, shortCode } from "./core";
import { ensureUpcomingCharges, placeName } from "./rent";

const AVATAR_COLORS = ["#F6CFAE", "#CFE0F7", "#E7D6F5", "#D3EDE4", "#F9D9C7", "#FBE9DF", "#E4EEFC", "#FDF1D8"];

export type NewAgreementInput = {
  unitId: string;
  /** A new tenant, or the id of someone already in the system (a renter moving to another unit). */
  tenant: { name: string; email: string; phone: string; company?: string; smsOptIn: boolean; whatsappOptIn: boolean } | { existingId: string };
  startDate: string;
  endDate: string;
  rentCents: number;
  depositCents: number;
  dueDay: number;
  actorId: string;
};

export async function createAgreement(db: DB, input: NewAgreementInput) {
  const row = (
    await db
      .select({ unit: units, property: properties })
      .from(units)
      .innerJoin(properties, eq(properties.id, units.propertyId))
      .where(eq(units.id, input.unitId))
      .limit(1)
  )[0];
  if (!row) throw new Error("Unit not found.");
  if (row.unit.status !== "vacant") throw new Error("This unit is not vacant.");
  if (input.endDate <= input.startDate) throw new Error("The end date must be after the start date.");

  const day = await getDemoDate(db);
  const at = demoTimestamp(day);
  let tenantId: string;
  if ("existingId" in input.tenant) {
    const existing = (await db.select().from(users).where(and(eq(users.id, input.tenant.existingId), eq(users.role, "tenant"))).limit(1))[0];
    if (!existing) throw new Error("That tenant wasn't found.");
    tenantId = existing.id;
    if (!existing.featured) await db.update(users).set({ featured: true }).where(eq(users.id, tenantId));
  } else {
    tenantId = newId("u_");
    await db.insert(users).values({
      id: tenantId,
      name: input.tenant.name.trim(),
      email: input.tenant.email.trim(),
      phone: input.tenant.phone.trim(),
      role: "tenant",
      company: input.tenant.company?.trim() || null,
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      smsOptIn: input.tenant.smsOptIn,
      whatsappOptIn: input.tenant.whatsappOptIn,
      featured: true,
    });
  }

  const leaseId = newId("l_");
  await db.insert(leases).values({
    id: leaseId,
    unitId: row.unit.id,
    tenantId,
    startDate: input.startDate,
    endDate: input.endDate,
    monthlyRentCents: input.rentCents,
    depositCents: input.depositCents,
    dueDay: input.dueDay,
    status: "sent",
    signToken: shortCode(10),
    sentAt: at,
  });
  await db.update(units).set({ status: "agreement_sent" }).where(eq(units.id, row.unit.id));

  const tenant = (await db.select().from(users).where(eq(users.id, tenantId)).limit(1))[0]!;
  await sendAgreementMessages(db, { leaseId, tenant, place: placeName(row.property, row.unit), rentCents: input.rentCents, startDate: input.startDate, at });
  await logActivity(db, {
    actorId: input.actorId,
    kind: "agreement_sent",
    text: `Agreement sent to ${tenant.name} for ${placeName(row.property, row.unit)}`,
    at,
  });
  await bumpVersion(db);
  return { leaseId, tenantId };
}

async function sendAgreementMessages(
  db: DB,
  a: { leaseId: string; tenant: typeof users.$inferSelect; place: string; rentCents: number; startDate: string; at: Date },
) {
  const link = `renter/sign/${a.leaseId}`;
  const first = a.tenant.name.split(" ")[0];
  await notify(db, {
    to: a.tenant,
    channels: ["whatsapp", "sms"],
    template: "agreement_sent",
    body: `Hi ${first}, your rental agreement for ${a.place} is ready: ${money(a.rentCents)}/month starting ${formatLongDate(a.startDate)}. Review and sign it on your phone: ${prettyLink(link)}`,
    link,
    linkLabel: "Review & sign",
    at: a.at,
  });
  await notify(db, {
    to: a.tenant,
    channels: ["email"],
    template: "agreement_sent_email",
    subject: `Your rental agreement for ${a.place}`,
    body: `Hi ${first}, please review your rental agreement for ${a.place}. Rent is ${money(a.rentCents)} per month, starting ${formatDate(a.startDate)}. Open the agreement to read every clause and sign it electronically. Your signed copy will be emailed to you.`,
    link,
    linkLabel: "Review & sign",
    at: a.at,
  });
}

export async function resendAgreement(db: DB, leaseId: string, actorId: string) {
  const row = (
    await db
      .select({ lease: leases, unit: units, property: properties, tenant: users })
      .from(leases)
      .innerJoin(units, eq(units.id, leases.unitId))
      .innerJoin(properties, eq(properties.id, units.propertyId))
      .innerJoin(users, eq(users.id, leases.tenantId))
      .where(eq(leases.id, leaseId))
      .limit(1)
  )[0];
  if (!row || row.lease.status !== "sent") throw new Error("This agreement is not waiting for a signature.");
  const at = demoTimestamp(await getDemoDate(db));
  await sendAgreementMessages(db, {
    leaseId,
    tenant: row.tenant,
    place: placeName(row.property, row.unit),
    rentCents: row.lease.monthlyRentCents,
    startDate: row.lease.startDate,
    at,
  });
  await logActivity(db, { actorId, kind: "agreement_resent", text: `Agreement re-sent to ${row.tenant.name}`, at });
  await bumpVersion(db);
}

export async function cancelAgreement(db: DB, leaseId: string, actorId: string) {
  const lease = (await db.select().from(leases).where(eq(leases.id, leaseId)).limit(1))[0];
  if (!lease || lease.status !== "sent") throw new Error("Only an unsigned agreement can be cancelled.");
  await db.update(leases).set({ status: "cancelled" }).where(eq(leases.id, leaseId));
  await db.update(units).set({ status: "vacant" }).where(eq(units.id, lease.unitId));
  await logActivity(db, { actorId, kind: "agreement_cancelled", text: `Agreement cancelled`, at: demoTimestamp(await getDemoDate(db)) });
  await bumpVersion(db);
}

/** The tenant signs on their phone: the agreement is approved and the unit becomes Rented. */
export async function signAgreement(
  db: DB,
  input: { leaseId: string; tenantId: string; signatureName: string; signatureImage: string | null },
) {
  const row = (
    await db
      .select({ lease: leases, unit: units, property: properties, tenant: users })
      .from(leases)
      .innerJoin(units, eq(units.id, leases.unitId))
      .innerJoin(properties, eq(properties.id, units.propertyId))
      .innerJoin(users, eq(users.id, leases.tenantId))
      .where(and(eq(leases.id, input.leaseId), eq(leases.tenantId, input.tenantId)))
      .limit(1)
  )[0];
  if (!row) throw new Error("Agreement not found.");
  if (row.lease.status !== "sent") throw new Error("This agreement has already been signed or cancelled.");
  if (input.signatureName.trim().length < 3) throw new Error("Type your full name to sign.");

  const day = await getDemoDate(db);
  const at = demoTimestamp(day);
  const { lease, unit, property, tenant } = row;
  const place = placeName(property, unit);

  await db
    .update(leases)
    .set({ status: "active", signedAt: at, signatureName: input.signatureName.trim(), signatureImage: input.signatureImage })
    .where(eq(leases.id, lease.id));
  await db.update(units).set({ status: "rented" }).where(eq(units.id, unit.id));

  if (lease.depositCents > 0) {
    await db.insert(charges).values({
      id: newId("c_"),
      leaseId: lease.id,
      type: "other",
      period: lease.startDate.slice(0, 7),
      description: `Security deposit · ${place}`,
      amountCents: lease.depositCents,
      dueDate: lease.startDate < day ? day : lease.startDate,
      reminderPreSent: true,
      reminderDueSent: true,
      lateNoticeSent: true,
    });
  }
  await ensureUpcomingCharges(db, day);

  await notify(db, {
    to: tenant,
    channels: ["email"],
    template: "agreement_signed_tenant",
    subject: `Signed: your rental agreement for ${place}`,
    body: `Welcome, ${tenant.name.split(" ")[0]}! Your agreement for ${place} is signed and approved. Your copy is attached. Rent of ${money(lease.monthlyRentCents)} is due on day ${lease.dueDay} of each month; you'll get a reminder with a pay link before every due date.`,
    link: `renter/lease/${lease.id}`,
    linkLabel: "View signed agreement",
    at,
  });
  const owner = (await db.select().from(users).where(eq(users.id, property.ownerId)).limit(1))[0];
  if (owner) {
    await notify(db, {
      to: owner,
      channels: ["app"],
      template: "owner_agreement_signed",
      subject: `${tenant.name} signed the agreement`,
      body: `${place} is now rented at ${money(lease.monthlyRentCents)}/month from ${formatDate(lease.startDate)}.`,
      link: `/dashboard/units/${unit.id}`,
      linkLabel: "Open unit",
      at,
    });
  }
  await logActivity(db, { actorId: tenant.id, kind: "agreement_signed", text: `${tenant.name} signed the agreement for ${place}`, at });
  await bumpVersion(db);
}
