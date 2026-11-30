"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import {
  DEFAULT_AUTOMATION,
  DEFAULT_GENERAL,
  type AutomationSettings,
  type GeneralSettings,
} from "@/lib/app-settings";
import { bumpVersion, setSetting } from "@/lib/server/core";
import { requireOwner } from "@/lib/server/session";

type Result = { ok: true; message: string } | { ok: false; error: string };

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export async function saveAutomationAction(input: AutomationSettings): Promise<Result> {
  await requireOwner();
  const d = DEFAULT_AUTOMATION;
  const a: AutomationSettings = {
    invoice: { on: !!input.invoice?.on, daysBefore: clamp(input.invoice?.daysBefore, 1, 30, d.invoice.daysBefore) },
    preReminder: { on: !!input.preReminder?.on, daysBefore: clamp(input.preReminder?.daysBefore, 1, 14, d.preReminder.daysBefore) },
    dueDay: { on: !!input.dueDay?.on },
    lateFee: { on: !!input.lateFee?.on },
    lateNotice: { on: !!input.lateNotice?.on },
    followUps: { on: !!input.followUps?.on, everyDays: clamp(input.followUps?.everyDays, 1, 14, 3), max: clamp(input.followUps?.max, 1, 10, 4) },
    balance: { on: !!input.balance?.on, afterDays: clamp(input.balance?.afterDays, 1, 14, 2) },
    renewal: { on: !!input.renewal?.on, firstDays: clamp(input.renewal?.firstDays, 30, 180, 90), secondDays: clamp(input.renewal?.secondDays, 14, 120, 60) },
  };
  if (a.renewal.secondDays >= a.renewal.firstDays) return { ok: false, error: "The second renewal reminder must come after the first (fewer days before the lease ends)." };
  if (a.preReminder.on && a.invoice.on && a.preReminder.daysBefore >= a.invoice.daysBefore) return { ok: false, error: "The reminder should go out after the invoice (fewer days before the due date)." };
  const db = await getDb();
  await setSetting(db, "automation", JSON.stringify(a));
  await bumpVersion(db);
  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Reminder schedule saved. It applies from the next demo day." };
}

export async function saveGeneralAction(input: GeneralSettings): Promise<Result> {
  await requireOwner();
  const g: GeneralSettings = {
    company: String(input.company ?? "").trim().slice(0, 80) || DEFAULT_GENERAL.company,
    replyEmail: String(input.replyEmail ?? "").trim().slice(0, 120),
    phone: String(input.phone ?? "").trim().slice(0, 30),
    timezone: String(input.timezone ?? DEFAULT_GENERAL.timezone),
    sendTime: /^\d{2}:\d{2}$/.test(String(input.sendTime)) ? String(input.sendTime) : DEFAULT_GENERAL.sendTime,
    quietWeekends: !!input.quietWeekends,
    defaultGraceDays: clamp(input.defaultGraceDays, 0, 15, 3),
    defaultDueDay: clamp(input.defaultDueDay, 1, 28, 1),
  };
  if (g.replyEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.replyEmail)) return { ok: false, error: "Enter a valid reply-to email." };
  const db = await getDb();
  await setSetting(db, "general", JSON.stringify(g));
  await bumpVersion(db);
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "General settings saved." };
}
