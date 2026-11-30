import "server-only";

/** A third-party app counts as connected only when its real credentials are set on the server. */
export type IntegrationView = { key: string; name: string; group: string; text: string; envs: string[]; connected: boolean; missing: string[]; fallback: string };

const APPS: Omit<IntegrationView, "connected" | "missing">[] = [
  { key: "anthropic", name: "Claude AI", group: "AI", text: "Compares move-in and move-out photos and lists the damage.", envs: ["ANTHROPIC_API_KEY"], fallback: "Demo photos use their known results; uploaded photos are reviewed by hand." },
  { key: "stripe", name: "Stripe", group: "Payments", text: "Card payments from the pay link, with automatic receipts.", envs: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"], fallback: "Payments use the built-in test card." },
  { key: "plaid", name: "Plaid (bank transfer)", group: "Payments", text: "ACH transfers straight from the tenant's bank account.", envs: ["PLAID_CLIENT_ID", "PLAID_SECRET"], fallback: "Bank transfers use a test account." },
  { key: "twilio", name: "Twilio SMS", group: "Messaging", text: "Sends invoices and reminders by text message.", envs: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER"], fallback: "Texts arrive on the tenant phone simulator." },
  { key: "whatsapp", name: "WhatsApp Business", group: "Messaging", text: "Agreements, reminders and receipts on WhatsApp.", envs: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"], fallback: "WhatsApp messages arrive on the tenant phone simulator." },
  { key: "sendgrid", name: "SendGrid email", group: "Messaging", text: "Invoices, late notices and receipts by email.", envs: ["SENDGRID_API_KEY", "SENDGRID_FROM_EMAIL"], fallback: "Emails arrive in the simulator's Mail app." },
  { key: "quickbooks", name: "QuickBooks", group: "Accounting & calendar", text: "Sync rent income and late fees for your bookkeeper.", envs: ["QUICKBOOKS_CLIENT_ID", "QUICKBOOKS_CLIENT_SECRET"], fallback: "Use the CSV export on the Reports page." },
  { key: "google", name: "Google Calendar", group: "Accounting & calendar", text: "Due dates and lease ends on your calendar.", envs: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], fallback: "Not used yet." },
];

export function integrationStatus(): IntegrationView[] {
  return APPS.map((a) => {
    const missing = a.envs.filter((e) => !process.env[e]);
    return { ...a, missing, connected: missing.length === 0 };
  });
}
