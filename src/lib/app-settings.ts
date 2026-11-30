/** Owner-editable settings, stored as JSON in the settings table. Shared by server and client code. */

export type ReminderKey = "invoice" | "preReminder" | "dueDay" | "lateFee" | "lateNotice" | "followUps" | "balance" | "renewal";

export type AutomationSettings = {
  invoice: { on: boolean; daysBefore: number };
  preReminder: { on: boolean; daysBefore: number };
  dueDay: { on: boolean };
  lateFee: { on: boolean };
  lateNotice: { on: boolean };
  followUps: { on: boolean; everyDays: number; max: number };
  balance: { on: boolean; afterDays: number };
  renewal: { on: boolean; firstDays: number; secondDays: number };
};

export type GeneralSettings = {
  company: string;
  replyEmail: string;
  phone: string;
  timezone: string;
  sendTime: string; // HH:MM, when the daily reminders go out
  quietWeekends: boolean;
  defaultGraceDays: number;
  defaultDueDay: number;
};

export type IntegrationKey = "stripe" | "plaid" | "twilio" | "whatsapp" | "sendgrid" | "quickbooks" | "google";
export type IntegrationState = { connected: boolean; account?: string; connectedOn?: string };
export type Integrations = Record<IntegrationKey, IntegrationState>;

export const DEFAULT_AUTOMATION: AutomationSettings = {
  invoice: { on: true, daysBefore: 10 },
  preReminder: { on: true, daysBefore: 3 },
  dueDay: { on: true },
  lateFee: { on: true },
  lateNotice: { on: true },
  followUps: { on: true, everyDays: 3, max: 4 },
  balance: { on: true, afterDays: 2 },
  renewal: { on: true, firstDays: 90, secondDays: 60 },
};

export const DEFAULT_GENERAL: GeneralSettings = {
  company: "Mitchell Properties LLC",
  replyEmail: "rent@mitchellproperties.example.com",
  phone: "(512) 555-0100",
  timezone: "America/Chicago",
  sendTime: "09:00",
  quietWeekends: false,
  defaultGraceDays: 3,
  defaultDueDay: 1,
};

export const DEFAULT_INTEGRATIONS: Integrations = {
  stripe: { connected: true, account: "acct_demo_mitchell", connectedOn: "2026-01-12" },
  plaid: { connected: true, account: "Chase Business ••4821", connectedOn: "2026-01-12" },
  twilio: { connected: true, account: "+1 (512) 555-0199", connectedOn: "2026-01-14" },
  whatsapp: { connected: true, account: "Mitchell Properties (verified)", connectedOn: "2026-01-14" },
  sendgrid: { connected: true, account: "rent@mitchellproperties.example.com", connectedOn: "2026-01-12" },
  quickbooks: { connected: false },
  google: { connected: false },
};

/** Merges stored JSON over the defaults, so new fields always have a value. */
export function mergeSettings<T extends object>(defaults: T, raw: string | null): T {
  if (!raw) return structuredClone(defaults);
  try {
    const stored = JSON.parse(raw) as Partial<T>;
    const out = structuredClone(defaults) as Record<string, unknown>;
    for (const [k, v] of Object.entries(stored)) {
      const d = out[k];
      out[k] = d && typeof d === "object" && v && typeof v === "object" ? { ...d, ...v } : v;
    }
    return out as T;
  } catch {
    return structuredClone(defaults);
  }
}
