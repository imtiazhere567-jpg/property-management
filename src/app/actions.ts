"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { resetDemo } from "@/lib/seed";
import { advanceClock } from "@/lib/server/rent";
import { clearSession, requireOwner, setSession } from "@/lib/server/session";

export async function openSplitScreen() {
  await getDb();
  await setSession("u_owner");
  redirect("/demo");
}

export async function logout() {
  await clearSession();
  redirect("/login");
}

export async function advanceClockAction(days: number) {
  await requireOwner();
  const n = Math.max(1, Math.min(31, Math.round(days)));
  const db = await getDb();
  const day = await advanceClock(db, n);
  return { day };
}

export async function resetDemoAction() {
  await requireOwner();
  const db = await getDb();
  await resetDemo(db);
  return { ok: true };
}
