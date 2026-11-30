import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { leases, properties, renewalOffers, units, users } from "@/db/schema";
import { addDays, addMonths, diffDays, formatDate, formatLongDate, money } from "@/lib/format";
import { bumpVersion, demoTimestamp, getAutomation, getDemoDate, logActivity, newId, notify } from "./core";
import { placeName } from "./rent";

const first = (n: string) => n.split(" ")[0];

async function leaseContext(db: DB, leaseId: string) {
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
  if (!row) throw new Error("Lease not found.");
  const owner = (await db.select().from(users).where(eq(users.id, row.property.ownerId)).limit(1))[0]!;
  return { ...row, owner, place: placeName(row.property, row.unit) };
}

async function offerContext(db: DB, offerId: string, tenantId: string) {
  const offer = (await db.select().from(renewalOffers).where(eq(renewalOffers.id, offerId)).limit(1))[0];
  if (!offer) throw new Error("This renewal offer no longer exists.");
  const c = await leaseContext(db, offer.leaseId);
  if (c.tenant.id !== tenantId) throw new Error("This offer isn't for you.");
  if (offer.status !== "sent" && offer.status !== "discuss") throw new Error("This offer has already been answered or replaced.");
  return { offer, ...c };
}

/** A signed renewal (upcoming lease) that follows this lease, if any. */
async function renewalOf(db: DB, leaseId: string) {
  return (await db.select().from(leases).where(and(eq(leases.renewedFromId, leaseId), inArray(leases.status, ["upcoming", "active"]))).limit(1))[0];
}

/* ---------------- Owner sends an offer ---------------- */
export async function sendRenewalOffer(db: DB, input: { leaseId: string; newRentCents: number; months: number; actorId: string }) {
  const c = await leaseContext(db, input.leaseId);
  if (c.lease.status !== "active") throw new Error(c.lease.status === "ending" ? "This tenant has given notice to move out." : "Only an active lease can be renewed.");
  if (await renewalOf(db, c.lease.id)) throw new Error("This lease has already been renewed.");
  if (!Number.isFinite(input.newRentCents) || input.newRentCents <= 0) throw new Error("Enter the new monthly rent.");
  if (![6, 12, 24, 36].includes(input.months)) throw new Error("Choose a term.");

  const day = await getDemoDate(db);
  const at = demoTimestamp(day);
  await db
    .update(renewalOffers)
    .set({ status: "replaced" })
    .where(and(eq(renewalOffers.leaseId, c.lease.id), inArray(renewalOffers.status, ["sent", "discuss"])));
  const newStart = addDays(c.lease.endDate, 1);
  const newEnd = addDays(addMonths(newStart, input.months), -1);
  const id = newId("o_");
  await db.insert(renewalOffers).values({
    id,
    leaseId: c.lease.id,
    newRentCents: Math.round(input.newRentCents),
    newStartDate: newStart,
    newEndDate: newEnd,
    months: input.months,
    status: "sent",
    sentOn: day,
    createdAt: at,
  });
  const change = input.newRentCents - c.lease.monthlyRentCents;
  const changeText = change === 0 ? "at the same rent" : `at ${money(input.newRentCents)}/month (${change > 0 ? "+" : "−"}${money(Math.abs(change))})`;
  const link = `renter/renewal/${id}`;
  await notify(db, {
    to: c.tenant,
    channels: ["whatsapp", "sms"],
    template: "renewal_offer",
    body: `Hi ${first(c.tenant.name)}, your lease for ${c.place} ends ${formatLongDate(c.lease.endDate)}. We'd like to offer you a ${input.months}-month renewal ${changeText}. Renew, move out or let's talk: rentflow.app/renew/${id.slice(-6)}`,
    link,
    linkLabel: "See offer",
    at,
  });
  await notify(db, {
    to: c.tenant,
    channels: ["email"],
    template: "renewal_offer_email",
    subject: `Renewal offer for ${c.place}`,
    body: `Hi ${first(c.tenant.name)}, your current lease ends on ${formatDate(c.lease.endDate)}. We'd love for you to stay: a ${input.months}-month renewal from ${formatDate(newStart)} to ${formatDate(newEnd)} ${changeText}. Open the offer to renew and sign, tell us you're moving out, or ask to talk it over.`,
    link,
    linkLabel: "See offer",
    at,
  });
  await logActivity(db, { actorId: input.actorId, kind: "renewal_offer", text: `Renewal offer sent to ${c.tenant.name}: ${money(input.newRentCents)}/mo for ${input.months} months`, at });
  await bumpVersion(db);
  return { id };
}

/* ---------------- Tenant: renew and sign ---------------- */
export async function acceptRenewal(db: DB, input: { offerId: string; tenantId: string; signatureName: string; signatureImage: string | null }) {
  const c = await offerContext(db, input.offerId, input.tenantId);
  if (input.signatureName.trim().length < 3) throw new Error("Type your full name to sign.");
  if (c.lease.status !== "active") throw new Error("This lease can no longer be renewed.");
  const day = await getDemoDate(db);
  const at = demoTimestamp(day);
  await db.update(renewalOffers).set({ status: "accepted", respondedOn: day }).where(eq(renewalOffers.id, c.offer.id));
  const newLeaseId = newId("l_");
  await db.insert(leases).values({
    id: newLeaseId,
    unitId: c.unit.id,
    tenantId: c.tenant.id,
    startDate: c.offer.newStartDate,
    endDate: c.offer.newEndDate,
    monthlyRentCents: c.offer.newRentCents,
    depositCents: c.lease.depositCents, // the deposit carries over
    dueDay: c.lease.dueDay,
    status: "upcoming",
    sentAt: c.offer.createdAt,
    signedAt: at,
    signatureName: input.signatureName.trim(),
    signatureImage: input.signatureImage,
    renewedFromId: c.lease.id,
  });
  await notify(db, {
    to: c.tenant,
    channels: ["email"],
    template: "renewal_signed_tenant",
    subject: `Renewed: ${c.place} until ${formatDate(c.offer.newEndDate)}`,
    body: `Thanks for staying, ${first(c.tenant.name)}! Your renewal is signed. From ${formatDate(c.offer.newStartDate)} your rent is ${money(c.offer.newRentCents)}/month, and your rent reminders will use the new amount automatically. Your deposit carries over.`,
    link: `renter/lease/${newLeaseId}`,
    linkLabel: "View renewed lease",
    at,
  });
  await notify(db, {
    to: c.owner,
    channels: ["app"],
    template: "owner_renewal_signed",
    subject: `${c.tenant.name} renewed`,
    body: `${c.place} · ${money(c.offer.newRentCents)}/mo from ${formatDate(c.offer.newStartDate)} to ${formatDate(c.offer.newEndDate)}.`,
    link: `/dashboard/units/${c.unit.id}`,
    linkLabel: "Open unit",
    at,
  });
  await logActivity(db, { actorId: c.tenant.id, kind: "renewal_signed", text: `${c.tenant.name} renewed ${c.place} at ${money(c.offer.newRentCents)}/mo`, at });
  await bumpVersion(db);
  return { leaseId: newLeaseId };
}

/* ---------------- Tenant: notice to vacate ---------------- */
export async function giveNotice(db: DB, input: { leaseId: string; tenantId: string; moveOutDate: string; reason?: string; offerId?: string }) {
  const c = await leaseContext(db, input.leaseId);
  if (c.tenant.id !== input.tenantId) throw new Error("This lease isn't yours.");
  if (c.lease.status !== "active") throw new Error("Notice has already been given for this lease.");
  if (await renewalOf(db, c.lease.id)) throw new Error("You've already renewed this lease.");
  const day = await getDemoDate(db);
  if (input.moveOutDate < day || input.moveOutDate > c.lease.endDate) throw new Error(`Pick a move-out date between today and ${formatDate(c.lease.endDate)}.`);
  const at = demoTimestamp(day);
  if (input.offerId) await db.update(renewalOffers).set({ status: "declined", respondedOn: day, tenantComment: input.reason?.trim() || null }).where(eq(renewalOffers.id, input.offerId));
  await db.update(renewalOffers).set({ status: "withdrawn" }).where(and(eq(renewalOffers.leaseId, c.lease.id), inArray(renewalOffers.status, ["sent", "discuss"])));
  await db.update(leases).set({ status: "ending", moveOutDate: input.moveOutDate }).where(eq(leases.id, c.lease.id));
  await db.update(units).set({ status: "notice" }).where(eq(units.id, c.unit.id));

  await notify(db, {
    to: c.tenant,
    channels: ["sms", "email"],
    template: "notice_confirmed",
    subject: `Move-out notice received for ${c.place}`,
    body: `Hi ${first(c.tenant.name)}, we've recorded your move-out on ${formatLongDate(input.moveOutDate)}. Your deposit will be settled within ${c.property.depositReturnDays} days after you leave.`,
    link: `renter/lease/${c.lease.id}`,
    linkLabel: "View lease",
    at,
  });
  await notify(db, {
    to: c.owner,
    channels: ["app", "email"],
    template: "owner_vacancy_alert",
    subject: `Vacancy alert: ${c.place} from ${formatDate(input.moveOutDate)}`,
    body: `${c.tenant.name} is moving out on ${formatLongDate(input.moveOutDate)}${input.reason?.trim() ? ` ("${input.reason.trim()}")` : ""}. List the unit early to avoid an empty month; current rent ${money(c.lease.monthlyRentCents)}/mo.`,
    link: `/dashboard/units/${c.unit.id}`,
    linkLabel: "Open unit",
    at,
  });
  await logActivity(db, { actorId: c.tenant.id, kind: "notice", text: `${c.tenant.name} gave notice: moving out of ${c.place} on ${formatDate(input.moveOutDate)}`, at });
  await bumpVersion(db);
}

export async function declineRenewal(db: DB, input: { offerId: string; tenantId: string; moveOutDate: string; reason?: string }) {
  const c = await offerContext(db, input.offerId, input.tenantId);
  await giveNotice(db, { leaseId: c.lease.id, tenantId: input.tenantId, moveOutDate: input.moveOutDate, reason: input.reason, offerId: c.offer.id });
}

/* ---------------- Tenant: let's talk ---------------- */
export async function discussRenewal(db: DB, input: { offerId: string; tenantId: string; comment: string }) {
  const c = await offerContext(db, input.offerId, input.tenantId);
  const comment = input.comment.trim();
  if (comment.length < 3) throw new Error("Tell your landlord what you'd like to discuss.");
  const day = await getDemoDate(db);
  const at = demoTimestamp(day);
  await db.update(renewalOffers).set({ status: "discuss", tenantComment: comment, respondedOn: day }).where(eq(renewalOffers.id, c.offer.id));
  await notify(db, {
    to: c.owner,
    channels: ["app"],
    template: "owner_renewal_discuss",
    subject: `${c.tenant.name} wants to discuss the renewal`,
    body: `"${comment}" · ${c.place}, offer ${money(c.offer.newRentCents)}/mo. Call ${c.tenant.phone} or send a revised offer.`,
    link: `/dashboard/units/${c.unit.id}#renewal`,
    linkLabel: "Send revised offer",
    at,
  });
  await notify(db, { to: c.tenant, channels: ["sms"], template: "renewal_discuss_ack", body: `Thanks ${first(c.tenant.name)}, your landlord got your message about the renewal and will get back to you.`, at });
  await bumpVersion(db);
}

/* ---------------- Automation: reminders and lease ends ---------------- */
export async function leaseLifecycleForDay(db: DB, day: string) {
  const at = demoTimestamp(day, "08:00:00");
  const rows = await db
    .select({ lease: leases, unit: units, property: properties, tenant: users })
    .from(leases)
    .innerJoin(units, eq(units.id, leases.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .innerJoin(users, eq(users.id, leases.tenantId))
    .where(inArray(leases.status, ["active", "ending", "upcoming"]));
  const owner = (await db.select().from(users).where(eq(users.role, "owner")).limit(1))[0];
  const renewedFrom = new Set(rows.filter((r) => r.lease.renewedFromId).map((r) => r.lease.renewedFromId!));
  const withOffer = new Set(
    (await db.select({ leaseId: renewalOffers.leaseId }).from(renewalOffers).where(inArray(renewalOffers.status, ["sent", "discuss", "accepted"]))).map((o) => o.leaseId),
  );
  let autoRenewed = 0;
  const auto = (await getAutomation(db)).renewal;

  for (const { lease, unit, property, tenant } of rows) {
    const place = placeName(property, unit);
    const left = diffDays(lease.endDate, day);

    // 90 / 60 day reminders to the owner for leases nobody has acted on yet.
    if (auto.on && lease.status === "active" && !renewedFrom.has(lease.id) && !withOffer.has(lease.id) && owner && tenant.featured) {
      if (left <= auto.secondDays && !lease.reminder60Sent) {
        await notify(db, { to: owner, channels: ["app", "email"], template: "owner_renewal_60", subject: `${left} days left: ${tenant.name}'s lease`, body: `${place} ends ${formatDate(lease.endDate)}. Send a renewal offer now, or the unit may go vacant.`, link: `/dashboard/units/${unit.id}#renewal`, linkLabel: "Send renewal offer", at });
        await db.update(leases).set({ reminder60Sent: true, reminder90Sent: true }).where(eq(leases.id, lease.id));
      } else if (left <= auto.firstDays && !lease.reminder90Sent) {
        await notify(db, { to: owner, channels: ["app", "email"], template: "owner_renewal_90", subject: `${left} days left: ${tenant.name}'s lease`, body: `${place} ends ${formatDate(lease.endDate)} at ${money(lease.monthlyRentCents)}/mo. A good time to send a renewal offer.`, link: `/dashboard/units/${unit.id}#renewal`, linkLabel: "Send renewal offer", at });
        await db.update(leases).set({ reminder90Sent: true }).where(eq(leases.id, lease.id));
      }
    }

    // The lease is over: hand over to the renewal, auto-renew a background tenant, or free the unit.
    const lastDay = lease.status === "ending" && lease.moveOutDate ? lease.moveOutDate : lease.endDate;
    if ((lease.status === "active" || lease.status === "ending") && day > lastDay) {
      await db.update(leases).set({ status: "ended" }).where(eq(leases.id, lease.id));
      const next = rows.find((r) => r.lease.renewedFromId === lease.id && r.lease.status === "upcoming");
      if (next) {
        await db.update(leases).set({ status: "active" }).where(eq(leases.id, next.lease.id));
      } else if (lease.status === "active" && !tenant.featured) {
        // Background tenants quietly renew for 12 months at +3%, so the demo portfolio stays realistic.
        const start = addDays(lease.endDate, 1);
        await db.insert(leases).values({
          id: newId("l_"),
          unitId: unit.id,
          tenantId: tenant.id,
          startDate: start,
          endDate: addDays(addMonths(start, 12), -1),
          monthlyRentCents: Math.round((lease.monthlyRentCents * 1.03) / 2500) * 2500,
          depositCents: lease.depositCents,
          dueDay: lease.dueDay,
          status: "active",
          signedAt: at,
          signatureName: tenant.name,
          renewedFromId: lease.id,
        });
        autoRenewed += 1;
      } else {
        await db.update(units).set({ status: "vacant" }).where(eq(units.id, unit.id));
        if (owner) {
          await notify(db, { to: owner, channels: ["app"], template: "owner_unit_vacant", subject: `${place} is now vacant`, body: `${tenant.name}'s lease has ended. Send a new agreement from the unit page when you find a tenant.`, link: `/dashboard/units/${unit.id}#new-agreement`, linkLabel: "New agreement", at });
        }
      }
    }
  }
  if (autoRenewed && owner) {
    await notify(db, { to: owner, channels: ["app"], template: "owner_auto_renewed", subject: `${autoRenewed} ${autoRenewed === 1 ? "lease" : "leases"} renewed`, body: `Tenants signed 12-month renewals at +3% rent. New rent applies from the next due date.`, link: "/dashboard/agreements", linkLabel: "Open agreements", at });
  }
}

/* ---------------- Reads ---------------- */
export async function offersByLease(db: DB) {
  const rows = await db.select().from(renewalOffers).orderBy(desc(renewalOffers.createdAt));
  const map = new Map<string, typeof rows>();
  for (const o of rows) map.set(o.leaseId, [...(map.get(o.leaseId) ?? []), o]);
  return map;
}
