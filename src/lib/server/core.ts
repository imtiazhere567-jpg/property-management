import "server-only";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { activity, messages, settings, type Channel, type User } from "@/db/schema";
import { DEFAULT_AUTOMATION, DEFAULT_GENERAL, DEFAULT_INTEGRATIONS, mergeSettings, type AutomationSettings, type GeneralSettings, type Integrations } from "@/lib/app-settings";

export const DEFAULT_DEMO_DATE = "2026-11-27";

export function newId(prefix = "") {
  return prefix + randomBytes(9).toString("base64url");
}

export function shortCode(len = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(len);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/* ---------------- Settings & demo clock ---------------- */

export async function getSetting(db: DB, key: string) {
  const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

export async function setSetting(db: DB, key: string, value: string) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function getDemoDate(db: DB) {
  return (await getSetting(db, "demo_date")) ?? DEFAULT_DEMO_DATE;
}

/** Current wall-clock time in Austin, used as the time of day for demo events. */
function austinTimeOfDay() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("hour")}:${get("minute")}:${get("second")}`;
}

/**
 * A timestamp on the demo date. Times are stored as "wall clock" in UTC and always
 * displayed with timeZone UTC, so 9:00 AM stays 9:00 AM for every viewer.
 */
export function demoTimestamp(day: string, time?: string) {
  return new Date(`${day}T${time ?? austinTimeOfDay()}Z`);
}

/** Bumped after every change, so open dashboards and phones know to refresh. */
export async function bumpVersion(db: DB) {
  await db
    .insert(settings)
    .values({ key: "data_version", value: "1" })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: sql`(CAST(${settings.value} AS integer) + 1)::text` },
    });
}

export async function getVersion(db: DB) {
  return (await getSetting(db, "data_version")) ?? "0";
}

/* ---------------- Notifications ---------------- */

export type NotifyInput = {
  to: Pick<User, "id" | "smsOptIn" | "whatsappOptIn">;
  channels: Channel[];
  template: string;
  body: string;
  subject?: string;
  link?: string;
  linkLabel?: string;
  at: Date;
};

/**
 * The single place every module sends a message through. It respects SMS / WhatsApp
 * consent (A2P 10DLC) and falls back to email when no chat channel is allowed.
 * In this demo the "send" is a row in `messages`, which the phone simulator reads.
 */
export async function notify(db: DB, input: NotifyInput) {
  let channels = input.channels.filter(
    (c) => (c !== "sms" || input.to.smsOptIn) && (c !== "whatsapp" || input.to.whatsappOptIn),
  );
  const wantedChat = input.channels.some((c) => c === "sms" || c === "whatsapp");
  const hasChat = channels.some((c) => c === "sms" || c === "whatsapp");
  if (wantedChat && !hasChat && !channels.includes("email")) channels = [...channels, "email"];

  if (channels.length === 0) return;
  await db.insert(messages).values(
    channels.map((channel, i) => ({
      id: newId("m_"),
      recipientId: input.to.id,
      channel,
      subject: input.subject ?? null,
      body: input.body,
      link: input.link ?? null,
      linkLabel: input.linkLabel ?? null,
      template: input.template,
      sentAt: new Date(input.at.getTime() + i),
    })),
  );
}

export async function logActivity(db: DB, a: { actorId?: string | null; kind: string; text: string; at: Date }) {
  await db.insert(activity).values({ id: newId("a_"), actorId: a.actorId ?? null, kind: a.kind, text: a.text, at: a.at });
}

/** A short, friendly-looking public link for a deep link inside the phone app. */
export function prettyLink(link: string) {
  const code = link.split("/").pop()?.slice(-6) ?? "";
  if (link.startsWith("renter/pay")) return `rentflow.app/pay/${code}`;
  if (link.startsWith("renter/sign")) return `rentflow.app/sign/${code}`;
  if (link.startsWith("renter/receipt")) return `rentflow.app/r/${code}`;
  return `rentflow.app/${code}`;
}

/* ---------- Owner settings ---------- */

export async function getAutomation(db: DB): Promise<AutomationSettings> {
  return mergeSettings(DEFAULT_AUTOMATION, await getSetting(db, "automation"));
}
export async function getGeneral(db: DB): Promise<GeneralSettings> {
  return mergeSettings(DEFAULT_GENERAL, await getSetting(db, "general"));
}
export async function getIntegrations(db: DB): Promise<Integrations> {
  return mergeSettings(DEFAULT_INTEGRATIONS, await getSetting(db, "integrations"));
}
