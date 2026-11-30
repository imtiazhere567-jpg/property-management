import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { charges, conditionPhotos, conditionReports, damageItems, leases, messages, payments, properties, renewalOffers, units, users } from "@/db/schema";
import { leaseRooms, roomsForUnit } from "@/lib/condition";
import { photoSrc } from "./condition";
import { agreementSections } from "@/lib/agreement-text";
import { chargeStatus } from "@/lib/rent-status";
import { getDemoDate, getVersion } from "./core";
import { placeName } from "./rent";

/** Everything one person's phone shows: their messages and, for tenants, the renter app's data. */
export async function getPhoneData(db: DB, userId: string) {
  const user = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
  if (!user) return null;
  const [demoDate, version, msgs] = await Promise.all([
    getDemoDate(db),
    getVersion(db),
    db.select().from(messages).where(eq(messages.recipientId, userId)).orderBy(asc(messages.sentAt)),
  ]);

  let renter = null;
  if (user.role === "tenant") {
    const rows = await db
      .select({ lease: leases, unit: units, property: properties })
      .from(leases)
      .innerJoin(units, eq(units.id, leases.unitId))
      .innerJoin(properties, eq(properties.id, units.propertyId))
      .where(eq(leases.tenantId, userId))
      .orderBy(desc(leases.createdAt));
    const ownerIds = [...new Set(rows.map((r) => r.property.ownerId))];
    const owners = ownerIds.length ? await db.select().from(users).where(inArray(users.id, ownerIds)) : [];
    const leaseIds = rows.map((r) => r.lease.id);
    const [chargeRows, paymentRows] = leaseIds.length
      ? await Promise.all([
          db.select().from(charges).where(inArray(charges.leaseId, leaseIds)).orderBy(asc(charges.dueDate)),
          db.select().from(payments).where(inArray(payments.leaseId, leaseIds)).orderBy(desc(payments.paidOn), desc(payments.createdAt)),
        ])
      : [[], []];
    const [photoRows, reportRows] = leaseIds.length
      ? await Promise.all([
          db.select().from(conditionPhotos).where(inArray(conditionPhotos.leaseId, leaseIds)).orderBy(asc(conditionPhotos.createdAt)),
          db.select().from(conditionReports).where(and(inArray(conditionReports.leaseId, leaseIds), inArray(conditionReports.status, ["sent", "approved", "disputed", "settled"]))).orderBy(desc(conditionReports.createdAt)),
        ])
      : [[], []];
    const itemRows = reportRows.length ? await db.select().from(damageItems).where(inArray(damageItems.reportId, reportRows.map((r) => r.id))).orderBy(asc(damageItems.createdAt)) : [];
    const offerRows = leaseIds.length ? await db.select().from(renewalOffers).where(inArray(renewalOffers.leaseId, leaseIds)).orderBy(desc(renewalOffers.createdAt)) : [];
    const graceByLease = new Map(rows.map((r) => [r.lease.id, r.property.graceDays]));
    const placeByLease = new Map(rows.map((r) => [r.lease.id, placeName(r.property, r.unit)]));

    renter = {
      reports: reportRows.map((r) => {
        const l = rows.find((x) => x.lease.id === r.leaseId)!;
        const slots = leaseRooms(roomsForUnit(l.unit), photoRows.filter((p) => p.leaseId === r.leaseId));
        const ph = photoRows.filter((p) => p.leaseId === r.leaseId);
        return {
          id: r.id,
          number: r.number,
          status: r.status,
          place: placeName(l.property, l.unit),
          depositCents: r.depositCents,
          totalCents: r.totalCents,
          settlement: r.settlement,
          chargeId: r.chargeId,
          sentOn: r.sentOn,
          tenantComment: r.tenantComment,
          rooms: slots.map((s) => {
            const b = ph.find((p) => p.phase === "move_in" && p.room === s.room);
            const a = ph.find((p) => p.phase === "move_out" && p.room === s.room);
            return { room: s.room, label: s.label, before: b ? photoSrc(b) : null, after: a ? photoSrc(a) : null };
          }),
          items: itemRows
            .filter((i) => i.reportId === r.id)
            .map((i) => ({ id: i.id, room: i.room, roomLabel: i.roomLabel, label: i.label, description: i.description, kind: i.kind, include: i.include, costCents: i.costCents })),
        };
      }),
      offers: offerRows.map((o) => {
        const l = rows.find((r) => r.lease.id === o.leaseId)!;
        return {
          id: o.id,
          leaseId: o.leaseId,
          status: o.status,
          place: placeName(l.property, l.unit),
          currentRentCents: l.lease.monthlyRentCents,
          currentEndDate: l.lease.endDate,
          newRentCents: o.newRentCents,
          newStartDate: o.newStartDate,
          newEndDate: o.newEndDate,
          months: o.months,
          sentOn: o.sentOn,
          tenantComment: o.tenantComment,
        };
      }),
      leases: rows
        .filter((r) => r.lease.status !== "cancelled")
        .map(({ lease, unit, property }) => {
          const owner = owners.find((o) => o.id === property.ownerId);
          return {
            id: lease.id,
            status: lease.status,
            place: placeName(property, unit),
            propertyName: property.name,
            address: `${property.address}, ${property.city}, ${property.state}`,
            startDate: lease.startDate,
            endDate: lease.endDate,
            rentCents: lease.monthlyRentCents,
            depositCents: lease.depositCents,
            dueDay: lease.dueDay,
            graceDays: property.graceDays,
            signedAt: lease.signedAt?.toISOString() ?? null,
            signatureName: lease.signatureName,
            signatureImage: lease.signatureImage,
            moveOutDate: lease.moveOutDate,
            renewedFromId: lease.renewedFromId,
            ownerName: owner?.company ?? owner?.name ?? "Landlord",
            unit: { kind: property.kind, unitType: unit.unitType, sqft: unit.sizeSqft, bedrooms: unit.bedrooms, bathrooms: unit.bathrooms, floor: unit.floor },
            moveInPhotos: leaseRooms(roomsForUnit(unit), photoRows.filter((p) => p.leaseId === lease.id))
              .map((s) => ({ s, p: photoRows.find((p) => p.leaseId === lease.id && p.phase === "move_in" && p.room === s.room) }))
              .filter((x) => x.p)
              .map(({ s, p }) => ({ room: s.room, label: s.label, url: photoSrc(p!), takenOn: p!.takenOn })),
            sections: agreementSections({
              ownerName: owner?.name ?? "Landlord",
              ownerCompany: owner?.company ?? null,
              tenantName: user.name,
              tenantCompany: user.company,
              place: placeName(property, unit),
              address: property.address,
              city: property.city,
              state: property.state,
              commercial: property.kind !== "house",
              startDate: lease.startDate,
              endDate: lease.endDate,
              rentCents: lease.monthlyRentCents,
              depositCents: lease.depositCents,
              dueDay: lease.dueDay,
              lateFeeType: property.lateFeeType,
              lateFeeValue: property.lateFeeValue,
              graceDays: property.graceDays,
              depositReturnDays: property.depositReturnDays,
            }),
          };
        }),
      charges: chargeRows.map((c) => ({
        id: c.id,
        leaseId: c.leaseId,
        type: c.type,
        description: c.description,
        place: placeByLease.get(c.leaseId) ?? "",
        amountCents: c.amountCents,
        paidCents: c.paidCents,
        balance: c.amountCents - c.paidCents,
        dueDate: c.dueDate,
        period: c.period,
        invoiceNo: c.invoiceNo,
        invoiceSentOn: c.invoiceSentOn,
        status: chargeStatus(c, graceByLease.get(c.leaseId) ?? 3, demoDate),
      })),
      payments: paymentRows.map((p) => ({
        id: p.id,
        chargeId: p.chargeId,
        amountCents: p.amountCents,
        method: p.method,
        receiptNo: p.receiptNo,
        paidOn: p.paidOn,
        description: chargeRows.find((c) => c.id === p.chargeId)?.description ?? "Payment",
        place: placeByLease.get(p.leaseId) ?? "",
      })),
    };
  }

  return {
    demoDate,
    version,
    user: { id: user.id, name: user.name, role: user.role, company: user.company, phone: user.phone, email: user.email, avatarColor: user.avatarColor, smsOptIn: user.smsOptIn, whatsappOptIn: user.whatsappOptIn },
    messages: msgs.map((m) => ({
      id: m.id,
      channel: m.channel,
      subject: m.subject,
      body: m.body,
      link: m.link,
      linkLabel: m.linkLabel,
      sentAt: m.sentAt.toISOString(),
      read: Boolean(m.readAt),
    })),
    renter,
  };
}

export type PhoneData = NonNullable<Awaited<ReturnType<typeof getPhoneData>>>;

/** Tenants whose phone the simulator can show, each with the place they rent (or are about to). */
export async function phonePeople(db: DB) {
  const [rows, ls] = await Promise.all([
    db.select().from(users).where(eq(users.role, "tenant")).orderBy(desc(users.featured), asc(users.name)),
    db
      .select({ tenantId: leases.tenantId, status: leases.status, unit: units, property: properties })
      .from(leases)
      .innerJoin(units, eq(units.id, leases.unitId))
      .innerJoin(properties, eq(properties.id, units.propertyId))
      .where(inArray(leases.status, ["active", "ending", "sent", "upcoming"])),
  ]);
  const place = new Map<string, string>();
  for (const l of ls) if (!place.has(l.tenantId) || l.status === "active") place.set(l.tenantId, placeName(l.property, l.unit));
  return rows.map((u) => ({
    id: u.id,
    name: u.name,
    company: u.company,
    role: u.role,
    featured: u.featured,
    avatarColor: u.avatarColor,
    phone: u.phone,
    place: place.get(u.id) ?? null,
  }));
}
