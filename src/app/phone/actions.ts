"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { charges, leases, messages, type Channel } from "@/db/schema";
import { signAgreement } from "@/lib/server/agreements";
import { recordPayment } from "@/lib/server/rent";
import { respondToReport } from "@/lib/server/condition";

/*
 * Phone actions act on behalf of the person whose phone is open in the simulator.
 * In a real deployment the tenant would be identified by the signed link they received;
 * here every check still confirms the charge or agreement belongs to that tenant.
 */

type Result = { ok: true; receiptNo?: string; remaining?: number; amount?: number } | { ok: false; error: string };

export async function payChargeAction(tenantId: string, chargeId: string, amountCents: number, method: "card" | "ach"): Promise<Result> {
  const db = await getDb();
  const row = (
    await db
      .select({ id: charges.id })
      .from(charges)
      .innerJoin(leases, eq(leases.id, charges.leaseId))
      .where(and(eq(charges.id, chargeId), eq(leases.tenantId, tenantId)))
      .limit(1)
  )[0];
  if (!row) return { ok: false, error: "This payment link isn't valid for your account." };
  try {
    const r = await recordPayment(db, { chargeId, amountCents, method, reference: method === "card" ? "Visa •••• 4242" : "Checking •••• 6789", actorId: tenantId });
    return { ok: true, receiptNo: r.receiptNo, remaining: r.remaining, amount: r.amount };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function signAgreementAction(tenantId: string, leaseId: string, signatureName: string, signatureImage: string | null): Promise<Result> {
  if (signatureImage && signatureImage.length > 200_000) return { ok: false, error: "The signature image is too large." };
  try {
    await signAgreement(await getDb(), { leaseId, tenantId, signatureName, signatureImage });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function markReadAction(userId: string, channels: Channel[]): Promise<void> {
  const db = await getDb();
  await db
    .update(messages)
    .set({ readAt: new Date() })
    .where(and(eq(messages.recipientId, userId), inArray(messages.channel, channels), isNull(messages.readAt)));
}

/* ---------------- Lease renewals (tenant) ---------------- */
type SimpleResult = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): SimpleResult => ({ ok: false, error: (e as Error).message });

export async function acceptRenewalAction(tenantId: string, offerId: string, signatureName: string, signatureImage: string | null): Promise<SimpleResult> {
  if (signatureImage && signatureImage.length > 200_000) return { ok: false, error: "The signature image is too large." };
  try {
    const { acceptRenewal } = await import("@/lib/server/renewals");
    await acceptRenewal(await getDb(), { offerId, tenantId, signatureName, signatureImage });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function declineRenewalAction(tenantId: string, offerId: string, moveOutDate: string, reason: string): Promise<SimpleResult> {
  try {
    const { declineRenewal } = await import("@/lib/server/renewals");
    await declineRenewal(await getDb(), { offerId, tenantId, moveOutDate, reason });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function discussRenewalAction(tenantId: string, offerId: string, comment: string): Promise<SimpleResult> {
  try {
    const { discussRenewal } = await import("@/lib/server/renewals");
    await discussRenewal(await getDb(), { offerId, tenantId, comment });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function giveNoticeAction(tenantId: string, leaseId: string, moveOutDate: string, reason: string): Promise<SimpleResult> {
  try {
    const { giveNotice } = await import("@/lib/server/renewals");
    await giveNotice(await getDb(), { leaseId, tenantId, moveOutDate, reason });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** The tenant's answer to a move-out check: approve (deposit or pay separately) or dispute. */
export async function respondMoveOutAction(tenantId: string, reportId: string, decision: "approve" | "dispute", settlement?: "deposit" | "separate", comment?: string): Promise<Result> {
  try {
    await respondToReport(await getDb(), reportId, tenantId, { decision, settlement, comment });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
