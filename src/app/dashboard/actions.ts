"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { messages, properties, units, type PropertyKind, type UnitType } from "@/db/schema";
import { bumpVersion, demoTimestamp, getDemoDate, logActivity, newId } from "@/lib/server/core";
import { cancelAgreement, createAgreement, resendAgreement } from "@/lib/server/agreements";
import { recordPayment, sendManualReminder } from "@/lib/server/rent";
import { savePhoto } from "@/lib/server/condition";
import { requireOwner } from "@/lib/server/session";

export type ActionResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

const dollarsToCents = (v: FormDataEntryValue | null) => Math.round(parseFloat(String(v ?? "").replace(/[$,\s]/g, "")) * 100);
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();

export async function markNotificationsRead(): Promise<void> {
  const user = await requireOwner();
  const db = await getDb();
  await db.update(messages).set({ readAt: new Date() }).where(and(eq(messages.recipientId, user.id), isNull(messages.readAt)));
}

export async function sendReminderAction(chargeId: string): Promise<ActionResult> {
  const user = await requireOwner();
  try {
    await sendManualReminder(await getDb(), chargeId, user.id);
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Reminder sent by SMS / WhatsApp." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function logPaymentAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await requireOwner();
  const chargeId = str(form.get("chargeId"));
  const amount = dollarsToCents(form.get("amount"));
  const method = str(form.get("method")) as "cash" | "check" | "ach" | "card";
  if (!chargeId || !Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter an amount greater than $0." };
  if (!["cash", "ach"].includes(method)) return { ok: false, error: "Choose cash or bank transfer." };
  try {
    const r = await recordPayment(await getDb(), { chargeId, amountCents: amount, method, reference: str(form.get("reference")) || undefined, actorId: user.id });
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: `Payment logged. Receipt ${r.receiptNo} sent to the tenant.` };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function createPropertyAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await requireOwner();
  const kind = str(form.get("kind")) as PropertyKind;
  const name = str(form.get("name"));
  const address = str(form.get("address")) || name;
  const city = str(form.get("city"));
  const state = str(form.get("state")).toUpperCase();
  if (!["house", "plaza", "shop"].includes(kind)) return { ok: false, error: "Choose a property type." };
  if (name.length < 3 || city.length < 2 || state.length !== 2) return { ok: false, error: "Fill in the name, city and 2-letter state." };

  const feeType = str(form.get("lateFeeType"));
  const lateFeeType = feeType === "percent" ? "percent" : feeType === "none" ? "none" : "flat";
  const lateFeeRaw = parseFloat(str(form.get("lateFeeValue")) || "0");
  const graceDays = Math.max(0, Math.min(15, parseInt(str(form.get("graceDays")) || "3", 10)));
  const depositReturnDays = Math.max(1, Math.min(60, parseInt(str(form.get("depositReturnDays")) || "30", 10)));

  const db = await getDb();
  const pid = newId("p_");
  const floors = kind === "plaza" ? Math.max(1, Math.min(20, parseInt(str(form.get("floors")) || "1", 10))) : null;
  await db.insert(properties).values({
    id: pid,
    ownerId: user.id,
    name,
    kind,
    address,
    city,
    state,
    floors,
    lateFeeType,
    lateFeeValue: lateFeeType === "none" || !Number.isFinite(lateFeeRaw) ? 0 : Math.round(lateFeeRaw * 100),
    graceDays,
    depositReturnDays,
  });

  const rent = dollarsToCents(form.get("rent"));
  if (kind === "plaza") {
    const perFloor = Math.max(1, Math.min(30, parseInt(str(form.get("unitsPerFloor")) || "1", 10)));
    const rows: (typeof units.$inferInsert)[] = [];
    for (let f = 0; f < floors!; f++) {
      for (let n = 1; n <= perFloor; n++) {
        const type: UnitType = f === 0 ? "shop" : "office";
        rows.push({ id: newId("un_"), propertyId: pid, label: `${f === 0 ? "G" : f}-${String(n).padStart(2, "0")}`, unitType: type, floor: f, marketRentCents: Number.isFinite(rent) && rent > 0 ? rent : 150_000 });
      }
    }
    await db.insert(units).values(rows);
  } else {
    await db.insert(units).values({
      id: newId("un_"),
      propertyId: pid,
      label: kind === "house" ? "House" : "Shop",
      unitType: kind === "house" ? "house" : "shop",
      bedrooms: kind === "house" ? parseInt(str(form.get("bedrooms")) || "3", 10) : null,
      bathrooms: kind === "house" ? parseInt(str(form.get("bathrooms")) || "2", 10) : null,
      sizeSqft: parseInt(str(form.get("sqft")) || "0", 10) || null,
      marketRentCents: Number.isFinite(rent) && rent > 0 ? rent : 150_000,
    });
  }
  await logActivity(db, { actorId: user.id, kind: "property_added", text: `Added ${kind} "${name}"`, at: demoTimestamp(await getDemoDate(db)) });
  await bumpVersion(db);
  revalidatePath("/dashboard", "layout");
  return { ok: true, id: pid };
}

/** Edits a property's details and rent rules (and, for a single house or shop, its unit). */
export async function updatePropertyAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await requireOwner();
  const id = str(form.get("id"));
  const db = await getDb();
  const prop = (await db.select().from(properties).where(eq(properties.id, id)).limit(1))[0];
  if (!prop) return { ok: false, error: "Property not found." };
  const name = str(form.get("name"));
  const city = str(form.get("city"));
  const state = str(form.get("state")).toUpperCase();
  if (name.length < 3 || city.length < 2 || !/^[A-Z]{2}$/.test(state)) return { ok: false, error: "Fill in the name, city and 2-letter state." };
  const feeType = str(form.get("lateFeeType"));
  const lateFeeType = feeType === "percent" ? "percent" : feeType === "none" ? "none" : "flat";
  const lateFeeRaw = parseFloat(str(form.get("lateFeeValue")) || "0");
  if (lateFeeType !== "none" && (!Number.isFinite(lateFeeRaw) || lateFeeRaw <= 0)) return { ok: false, error: "Enter the late fee, or choose No late fee." };
  if (lateFeeType === "percent" && lateFeeRaw > 20) return { ok: false, error: "A percent late fee above 20% isn't allowed." };
  await db
    .update(properties)
    .set({
      name,
      address: str(form.get("address")) || name,
      city,
      state,
      lateFeeType,
      lateFeeValue: lateFeeType === "none" ? 0 : Math.round(lateFeeRaw * 100),
      graceDays: Math.max(0, Math.min(15, parseInt(str(form.get("graceDays")) || "3", 10))),
      depositReturnDays: Math.max(1, Math.min(60, parseInt(str(form.get("depositReturnDays")) || "30", 10))),
    })
    .where(eq(properties.id, id));
  if (prop.kind !== "plaza") {
    const unit = (await db.select().from(units).where(eq(units.propertyId, id)).limit(1))[0];
    if (unit) {
      const rent = dollarsToCents(form.get("rent"));
      const num = (k: string) => { const n = parseInt(str(form.get(k)), 10); return Number.isFinite(n) && n >= 0 ? n : null; };
      await db
        .update(units)
        .set({
          ...(Number.isFinite(rent) && rent > 0 ? { marketRentCents: rent } : {}),
          sizeSqft: num("sqft") || null,
          ...(prop.kind === "house" ? { bedrooms: num("bedrooms"), bathrooms: num("bathrooms") } : {}),
        })
        .where(eq(units.id, unit.id));
    }
  }
  await logActivity(db, { actorId: user.id, kind: "property_updated", text: `Updated "${name}"`, at: demoTimestamp(await getDemoDate(db)) });
  await bumpVersion(db);
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Property saved. New rules apply to rent from now on." };
}

export async function updateUnitRentAction(unitId: string, dollars: number): Promise<ActionResult> {
  await requireOwner();
  if (!Number.isFinite(dollars) || dollars <= 0) return { ok: false, error: "Enter a rent above $0." };
  const db = await getDb();
  await db.update(units).set({ marketRentCents: Math.round(dollars * 100) }).where(eq(units.id, unitId));
  await bumpVersion(db);
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function createAgreementAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await requireOwner();
  const existingId = form.get("tenantMode") === "existing" ? str(form.get("existingTenantId")) : "";
  const name = str(form.get("name"));
  const email = str(form.get("email"));
  const phone = str(form.get("phone"));
  if (form.get("tenantMode") === "existing" && !existingId) return { ok: false, error: "Choose the existing tenant." };
  if (!existingId) {
    if (name.split(" ").filter(Boolean).length < 2) return { ok: false, error: "Enter the tenant's first and last name." };
    if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
    if (phone.replace(/\D/g, "").length !== 10) return { ok: false, error: "Enter a 10-digit US phone number." };
  }
  const rentCents = dollarsToCents(form.get("rent"));
  const depositCents = dollarsToCents(form.get("deposit"));
  if (!Number.isFinite(rentCents) || rentCents <= 0) return { ok: false, error: "Enter the monthly rent." };
  const startDate = str(form.get("startDate"));
  const endDate = str(form.get("endDate"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return { ok: false, error: "Choose start and end dates." };
  try {
    const r = await createAgreement(await getDb(), {
      unitId: str(form.get("unitId")),
      tenant: existingId
        ? { existingId }
        : {
            name,
            email,
            phone,
            company: str(form.get("company")) || undefined,
            smsOptIn: form.get("smsOptIn") === "on",
            whatsappOptIn: form.get("whatsappOptIn") === "on",
          },
      startDate,
      endDate,
      rentCents,
      depositCents: Number.isFinite(depositCents) ? depositCents : 0,
      dueDay: Math.max(1, Math.min(28, parseInt(str(form.get("dueDay")) || "1", 10))),
      actorId: user.id,
    });
    const db = await getDb();
    let photos: { room: string; label?: string; url: string; source: "sample" | "upload" | "camera" }[] = [];
    try {
      photos = JSON.parse(str(form.get("photos")) || "[]");
    } catch {}
    for (const ph of Array.isArray(photos) ? photos.slice(0, 24) : []) {
      if (typeof ph?.url === "string" && typeof ph.room === "string") {
        await savePhoto(db, { leaseId: r.leaseId, phase: "move_in", room: ph.room, label: typeof ph.label === "string" ? ph.label : undefined, url: ph.url, source: ph.source === "camera" || ph.source === "upload" ? ph.source : "sample" }).catch(() => undefined);
      }
    }
    revalidatePath("/dashboard", "layout");
    return { ok: true, id: r.tenantId, message: `Agreement sent by WhatsApp, SMS and email${photos.length ? ` with ${photos.length} condition photos` : ""}.` };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function resendAgreementAction(leaseId: string): Promise<ActionResult> {
  const user = await requireOwner();
  try {
    await resendAgreement(await getDb(), leaseId, user.id);
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Agreement link sent again." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function cancelAgreementAction(leaseId: string): Promise<ActionResult> {
  const user = await requireOwner();
  try {
    await cancelAgreement(await getDb(), leaseId, user.id);
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Agreement cancelled. The unit is vacant again." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ---------------- Lease renewals ---------------- */
export async function sendRenewalOfferAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const user = await requireOwner();
  const rent = dollarsToCents(form.get("rent"));
  const months = parseInt(str(form.get("months")) || "12", 10);
  try {
    const { sendRenewalOffer } = await import("@/lib/server/renewals");
    await sendRenewalOffer(await getDb(), { leaseId: str(form.get("leaseId")), newRentCents: rent, months, actorId: user.id });
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Renewal offer sent by WhatsApp, SMS and email." };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
