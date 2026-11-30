import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  charges,
  conditionPhotos,
  conditionReports,
  damageItems,
  leases,
  properties,
  units,
  users,
  type ConditionPhoto,
  type PhotoSource,
} from "@/db/schema";
import { isCustomRoom, leaseRooms, roomsForUnit, samplePhoto, type RoomSlot } from "@/lib/condition";
import { formatLongDate, money } from "@/lib/format";
import { comparePhotos } from "./ai-compare";
import { bumpVersion, demoTimestamp, getDemoDate, logActivity, newId, notify, prettyLink } from "./core";
import { invoiceCounter, placeName, recordPayment } from "./rent";

const first = (name: string) => name.split(" ")[0]!;
const MAX_PHOTO = 4_500_000; // characters of a data: URL, after resizing in the browser

/** Where the browser loads a photo from: demo files directly, uploads through /api/photos. */
export const photoSrc = (p: { id: string; url: string }) => (p.url.startsWith("data:") ? `/api/photos/${p.id}` : p.url);

export function validPhotoUrl(url: string) {
  if (/^\/demo\/rooms\/[a-z]+-(before|after)\.jpg$/.test(url)) return true;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) && url.length <= MAX_PHOTO;
}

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
  if (!row) throw new Error("Lease not found");
  const defaults = roomsForUnit(row.unit);
  const photos = await photosFor(db, [leaseId]);
  return { ...row, photos, slots: leaseRooms(defaults, photos), editSlots: leaseRooms(defaults, photos, "edit"), place: placeName(row.property, row.unit) };
}

export async function photosFor(db: DB, leaseIds: string[]) {
  if (!leaseIds.length) return [] as ConditionPhoto[];
  return db.select().from(conditionPhotos).where(inArray(conditionPhotos.leaseId, leaseIds)).orderBy(asc(conditionPhotos.createdAt));
}

/** Saves (or replaces) one room photo for a lease. */
export async function savePhoto(db: DB, input: { leaseId: string; phase: "move_in" | "move_out"; room: string; label?: string; url: string; source: PhotoSource }) {
  if (!validPhotoUrl(input.url)) throw new Error("That photo couldn't be read. Use a JPEG or PNG image.");
  const ctx = await leaseContext(db, input.leaseId);
  let slot: RoomSlot | undefined = (input.phase === "move_in" ? ctx.editSlots : ctx.slots).find((s) => s.room === input.room);
  // A room the owner added (e.g. "Dining room"): allowed for move-in photos; move-out only covers rooms photographed at move-in.
  const label = input.label?.trim().replace(/\s+/g, " ").slice(0, 40);
  if (!slot && input.phase === "move_in" && isCustomRoom(input.room) && label) slot = { room: input.room, label };
  if (!slot) throw new Error("Unknown room for this unit.");
  const day = await getDemoDate(db);
  await db.delete(conditionPhotos).where(and(eq(conditionPhotos.leaseId, input.leaseId), eq(conditionPhotos.phase, input.phase), eq(conditionPhotos.room, input.room)));
  await db.insert(conditionPhotos).values({ id: newId("ph_"), leaseId: input.leaseId, phase: input.phase, room: slot.room, roomLabel: slot.label, url: input.url, source: input.source, takenOn: day });
  await bumpVersion(db);
}

/** Fills every missing room with the demo photo set. */
export async function applySamplePhotos(db: DB, leaseId: string, phase: "move_in" | "move_out") {
  const ctx = await leaseContext(db, leaseId);
  const have = new Set(ctx.photos.filter((p) => p.phase === phase).map((p) => p.room));
  const day = await getDemoDate(db);
  const slots = phase === "move_in" ? ctx.editSlots : ctx.slots;
  const rows = slots
    .filter((s) => s.scene && !have.has(s.room))
    .map((s) => ({ id: newId("ph_"), leaseId, phase, room: s.room, roomLabel: s.label, url: samplePhoto(slots, s.room, phase)!, source: "sample" as const, takenOn: day }));
  if (rows.length) await db.insert(conditionPhotos).values(rows);
  await bumpVersion(db);
}

export async function removePhoto(db: DB, photoId: string) {
  await db.delete(conditionPhotos).where(eq(conditionPhotos.id, photoId));
  await bumpVersion(db);
}

/* ---------------- Move-out comparison ---------------- */

/** Opens the move-out comparison for a lease (or returns the one already open). */
export async function startReport(db: DB, leaseId: string, actorId: string) {
  const existing = (await db.select().from(conditionReports).where(eq(conditionReports.leaseId, leaseId)).orderBy(desc(conditionReports.createdAt)).limit(1))[0];
  if (existing && existing.status !== "settled") return existing.id;
  const ctx = await leaseContext(db, leaseId);
  const day = await getDemoDate(db);
  const n = Number((await db.select({ n: sql<number>`COALESCE(MAX(${conditionReports.number}), 1000)` }).from(conditionReports))[0]?.n ?? 1000) + 1;
  const id = newId("cr_");
  await db.insert(conditionReports).values({ id, number: n, leaseId, unitId: ctx.unit.id, tenantId: ctx.tenant.id, depositCents: ctx.lease.depositCents, startedOn: day });
  await logActivity(db, { actorId, kind: "moveout", text: `Move-out check started for ${ctx.tenant.name} (${ctx.place})`, at: demoTimestamp(day) });
  await bumpVersion(db);
  return id;
}

async function reportRow(db: DB, reportId: string) {
  const r = (await db.select().from(conditionReports).where(eq(conditionReports.id, reportId)).limit(1))[0];
  if (!r) throw new Error("Comparison not found");
  return r;
}

const total = (items: { kind: string; include: boolean; costCents: number }[]) => items.filter((i) => i.kind === "damage" && i.include).reduce((s, i) => s + i.costCents, 0);

async function refreshTotal(db: DB, reportId: string) {
  const items = await db.select().from(damageItems).where(eq(damageItems.reportId, reportId));
  await db.update(conditionReports).set({ totalCents: total(items) }).where(eq(conditionReports.id, reportId));
}

/** Runs the AI comparison on every room that has a move-in and a move-out photo. Replaces earlier AI findings. */
export async function runComparison(db: DB, reportId: string, actorId: string) {
  const r = await reportRow(db, reportId);
  if (r.status === "sent" || r.status === "approved" || r.status === "settled") throw new Error("This comparison was already sent to the tenant.");
  const ctx = await leaseContext(db, r.leaseId);
  const photos = await photosFor(db, [r.leaseId]);
  const by = (phase: string, room: string) => photos.find((p) => p.phase === phase && p.room === room);
  const pairs = ctx.slots
    .map((s: RoomSlot) => ({ s, before: by("move_in", s.room), after: by("move_out", s.room) }))
    .filter((x) => x.before && x.after)
    .map(({ s, before, after }) => ({ room: s.room, label: s.label, scene: s.scene, before: before!.url, after: after!.url }));
  if (pairs.length === 0) throw new Error("Add at least one move-out photo for a room that has a move-in photo.");

  const result = await comparePhotos(pairs);
  const day = await getDemoDate(db);
  await db.delete(damageItems).where(and(eq(damageItems.reportId, reportId), eq(damageItems.source, "ai")));
  if (result.findings.length) {
    await db.insert(damageItems).values(
      result.findings.map((f) => ({
        id: newId("di_"),
        reportId,
        room: f.room,
        roomLabel: ctx.slots.find((s) => s.room === f.room)?.label ?? f.room,
        label: f.label,
        description: f.description,
        kind: f.kind,
        severity: f.severity,
        confidence: f.confidence,
        costCents: f.costCents,
        include: f.kind === "damage",
        source: "ai" as const,
      })),
    );
  }
  await db.update(conditionReports).set({ status: "compared", aiStatus: result.status, aiModel: result.model, aiNote: result.note, comparedOn: day }).where(eq(conditionReports.id, reportId));
  await refreshTotal(db, reportId);
  await logActivity(db, { actorId, kind: "moveout", text: `Photos compared for ${ctx.tenant.name}: ${result.findings.filter((f) => f.kind === "damage").length} damage items`, at: demoTimestamp(day) });
  await bumpVersion(db);
  return result;
}

export async function updateItem(db: DB, itemId: string, patch: { costCents?: number; include?: boolean; kind?: "damage" | "wear" }) {
  const item = (await db.select().from(damageItems).where(eq(damageItems.id, itemId)).limit(1))[0];
  if (!item) throw new Error("Item not found");
  const r = await reportRow(db, item.reportId);
  if (r.status !== "compared" && r.status !== "disputed") throw new Error("This comparison can't be changed now.");
  await db
    .update(damageItems)
    .set({
      ...(patch.costCents !== undefined ? { costCents: Math.max(0, Math.round(patch.costCents)) } : {}),
      ...(patch.include !== undefined ? { include: patch.include } : {}),
      ...(patch.kind ? { kind: patch.kind, include: patch.kind === "damage" } : {}),
    })
    .where(eq(damageItems.id, itemId));
  await refreshTotal(db, item.reportId);
  await bumpVersion(db);
}

export async function addItem(db: DB, reportId: string, input: { room: string; label: string; description: string; costCents: number }) {
  const r = await reportRow(db, reportId);
  if (r.status !== "compared" && r.status !== "disputed" && r.status !== "collecting") throw new Error("This comparison can't be changed now.");
  const ctx = await leaseContext(db, r.leaseId);
  const slot = ctx.slots.find((s) => s.room === input.room);
  await db.insert(damageItems).values({
    id: newId("di_"),
    reportId,
    room: input.room,
    roomLabel: slot?.label ?? "Other",
    label: input.label,
    description: input.description || "Added by the owner",
    kind: "damage",
    severity: "moderate",
    costCents: Math.max(0, Math.round(input.costCents)),
    include: true,
    source: "owner",
  });
  if (r.status === "collecting") await db.update(conditionReports).set({ status: "compared", comparedOn: await getDemoDate(db) }).where(eq(conditionReports.id, reportId));
  await refreshTotal(db, reportId);
  await bumpVersion(db);
}

export async function deleteItem(db: DB, itemId: string) {
  const item = (await db.select().from(damageItems).where(eq(damageItems.id, itemId)).limit(1))[0];
  if (!item) return;
  await db.delete(damageItems).where(eq(damageItems.id, itemId));
  await refreshTotal(db, item.reportId);
  await bumpVersion(db);
}

/** Sends the itemized comparison to the tenant's phone for approval. */
export async function sendReport(db: DB, reportId: string, actorId: string) {
  const r = await reportRow(db, reportId);
  if (r.status !== "compared" && r.status !== "disputed") throw new Error("Compare the photos before sending.");
  const ctx = await leaseContext(db, r.leaseId);
  const items = await db.select().from(damageItems).where(eq(damageItems.reportId, reportId));
  const amount = total(items);
  const day = await getDemoDate(db);
  const at = demoTimestamp(day, "11:00:00");
  const link = `renter/moveout/${reportId}`;
  const damageCount = items.filter((i) => i.kind === "damage" && i.include).length;
  await db.update(conditionReports).set({ status: "sent", sentOn: day, totalCents: amount }).where(eq(conditionReports.id, reportId));
  await notify(db, {
    to: ctx.tenant,
    channels: ["sms", "whatsapp", "email"],
    template: "moveout_statement",
    subject: `Move-out check for ${ctx.place}`,
    body:
      amount > 0
        ? `Hi ${first(ctx.tenant.name)}, your move-out check for ${ctx.place} is ready: ${damageCount} damage item${damageCount === 1 ? "" : "s"} totalling ${money(amount)}, with before and after photos for each. Please review and approve: ${prettyLink(link)}`
        : `Hi ${first(ctx.tenant.name)}, good news: your move-out check for ${ctx.place} found no damage. Your full deposit of ${money(r.depositCents)} will be returned. Details: ${prettyLink(link)}`,
    link,
    linkLabel: "Review move-out check",
    at,
  });
  await logActivity(db, { actorId, kind: "moveout", text: `Move-out check sent to ${ctx.tenant.name}: ${money(amount)}`, at });
  await bumpVersion(db);
}

/** The tenant's answer on their phone: approve (and how to pay) or dispute. */
export async function respondToReport(db: DB, reportId: string, tenantId: string, input: { decision: "approve" | "dispute"; settlement?: "deposit" | "separate"; comment?: string }) {
  const r = await reportRow(db, reportId);
  if (r.tenantId !== tenantId) throw new Error("This isn't your move-out check.");
  if (r.status !== "sent") throw new Error("This move-out check is no longer waiting for you.");
  const ctx = await leaseContext(db, r.leaseId);
  const owner = (await db.select().from(users).where(eq(users.id, ctx.property.ownerId)).limit(1))[0];
  const day = await getDemoDate(db);
  const at = demoTimestamp(day, "15:00:00");

  if (input.decision === "dispute") {
    const comment = (input.comment ?? "").trim().slice(0, 600);
    if (!comment) throw new Error("Tell your landlord what you disagree with.");
    await db.update(conditionReports).set({ status: "disputed", tenantComment: comment, respondedOn: day }).where(eq(conditionReports.id, reportId));
    if (owner) await notify(db, { to: owner, channels: ["app", "email"], template: "owner_moveout_disputed", subject: `${ctx.tenant.name} disputed the move-out check`, body: `${ctx.place}: “${comment}” Review the items and send a revised check.`, link: `/dashboard/comparisons/${reportId}`, linkLabel: "Open comparison", at });
    await bumpVersion(db);
    return { status: "disputed" as const };
  }

  const settlement = input.settlement === "separate" ? "separate" : "deposit";
  const amount = r.totalCents;
  let chargeId: string | null = null;
  if (amount > 0) {
    const nextInvoice = await invoiceCounter(db);
    chargeId = newId("c_");
    const invoiceNo = nextInvoice(day.slice(0, 7));
    await db.insert(charges).values({
      id: chargeId,
      leaseId: r.leaseId,
      type: "damage",
      period: day.slice(0, 7),
      description: `Move-out damage · ${ctx.place}`,
      amountCents: amount,
      dueDate: day,
      reminderPreSent: true,
      reminderDueSent: true,
      lateNoticeSent: true,
      invoiceNo,
      invoiceSentOn: day,
    });
    await notify(db, {
      to: ctx.tenant,
      channels: ["email"],
      template: "damage_invoice",
      subject: `Invoice ${invoiceNo}: move-out damage, ${money(amount)}`,
      body:
        settlement === "deposit"
          ? `Hi ${first(ctx.tenant.name)}, thanks for approving the move-out check for ${ctx.place}. Invoice ${invoiceNo} for ${money(amount)} is being paid from your security deposit of ${money(r.depositCents)}.`
          : `Hi ${first(ctx.tenant.name)}, thanks for approving the move-out check for ${ctx.place}. Invoice ${invoiceNo} for ${money(amount)} is due ${formatLongDate(day)}. You chose to pay it yourself (cash or bank transfer), so your full deposit of ${money(r.depositCents)} will be returned.`,
      link: `renter/invoice/${chargeId}`,
      linkLabel: "View invoice",
      at,
    });
  }
  await db.update(conditionReports).set({ status: amount > 0 ? "approved" : "settled", settlement, chargeId, respondedOn: day, settledOn: amount > 0 ? null : day }).where(eq(conditionReports.id, reportId));

  if (amount > 0 && settlement === "deposit") {
    const fromDeposit = Math.min(amount, r.depositCents);
    await recordPayment(db, { chargeId: chargeId!, amountCents: fromDeposit, method: "deposit", reference: `Deposit · move-out check #${r.number}`, actorId: tenantId, notifyOwner: false });
    const refund = r.depositCents - fromDeposit;
    const rest = amount - fromDeposit;
    await notify(db, {
      to: ctx.tenant,
      channels: ["sms", "whatsapp"],
      template: "deposit_settled",
      body:
        rest > 0
          ? `RentFlow: ${money(fromDeposit)} of your deposit covered the move-out damage. ${money(rest)} is still owed: ${prettyLink(`renter/pay/${chargeId}`)}`
          : `RentFlow: ${money(fromDeposit)} was taken from your deposit for the move-out damage. ${refund > 0 ? `The other ${money(refund)} is being refunded to you.` : "No refund is due."}`,
      link: rest > 0 ? `renter/pay/${chargeId}` : `renter/invoice/${chargeId}`,
      linkLabel: rest > 0 ? "Pay the rest" : "View invoice",
      at,
    });
  }

  if (owner) {
    await notify(db, {
      to: owner,
      channels: ["app"],
      template: "owner_moveout_approved",
      subject: `${ctx.tenant.name} approved the move-out check`,
      body:
        amount === 0
          ? `${ctx.place}: no damage. Return the full deposit of ${money(r.depositCents)}.`
          : settlement === "deposit"
            ? `${ctx.place}: ${money(amount)} taken from the ${money(r.depositCents)} deposit. Refund ${money(Math.max(0, r.depositCents - amount))}.`
            : `${ctx.place}: ${money(amount)} to be paid separately (cash or bank transfer). Log it when you receive it, and return the full deposit.`,
      link: `/dashboard/comparisons/${reportId}`,
      linkLabel: "Open comparison",
      at,
    });
  }
  await bumpVersion(db);
  return { status: amount > 0 ? ("approved" as const) : ("settled" as const) };
}

/* ---------------- Reading ---------------- */

export async function loadReport(db: DB, reportId: string) {
  const r = (await db.select().from(conditionReports).where(eq(conditionReports.id, reportId)).limit(1))[0];
  if (!r) return null;
  const ctx = await leaseContext(db, r.leaseId);
  const [items, photos, charge] = await Promise.all([
    db.select().from(damageItems).where(eq(damageItems.reportId, reportId)).orderBy(asc(damageItems.createdAt)),
    photosFor(db, [r.leaseId]),
    r.chargeId ? db.select().from(charges).where(eq(charges.id, r.chargeId)).limit(1).then((x) => x[0] ?? null) : Promise.resolve(null),
  ]);
  return { report: r, ...ctx, items, photos, charge };
}
export type LoadedReport = NonNullable<Awaited<ReturnType<typeof loadReport>>>;

/** Every comparison, newest first, with what the list needs. */
export async function listReports(db: DB) {
  const rows = await db
    .select({ report: conditionReports, unit: units, property: properties, tenant: users, lease: leases })
    .from(conditionReports)
    .innerJoin(leases, eq(leases.id, conditionReports.leaseId))
    .innerJoin(units, eq(units.id, conditionReports.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .innerJoin(users, eq(users.id, conditionReports.tenantId))
    .orderBy(desc(conditionReports.startedOn), desc(conditionReports.number));
  const ids = rows.map((r) => r.report.id);
  const items = ids.length ? await db.select().from(damageItems).where(inArray(damageItems.reportId, ids)) : [];
  const leaseIds = [...new Set(rows.map((r) => r.lease.id))];
  const thumbs = leaseIds.length
    ? await db.select({ id: conditionPhotos.id, leaseId: conditionPhotos.leaseId, phase: conditionPhotos.phase, url: conditionPhotos.url, room: conditionPhotos.room }).from(conditionPhotos).where(inArray(conditionPhotos.leaseId, leaseIds))
    : [];
  return rows.map((r) => {
    const its = items.filter((i) => i.reportId === r.report.id);
    const after = thumbs.filter((t) => t.leaseId === r.lease.id && t.phase === "move_out");
    return {
      ...r,
      place: placeName(r.property, r.unit),
      damageCount: its.filter((i) => i.kind === "damage" && i.include).length,
      wearCount: its.filter((i) => i.kind === "wear").length,
      thumb: (() => {
        const t = after[0] ?? thumbs.find((x) => x.leaseId === r.lease.id);
        return t ? photoSrc(t) : null;
      })(),
      photoCount: thumbs.filter((t) => t.leaseId === r.lease.id).length,
    };
  });
}
export type ReportListRow = Awaited<ReturnType<typeof listReports>>[number];
