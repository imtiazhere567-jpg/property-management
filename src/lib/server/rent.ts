import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { charges, conditionReports, leases, payments, properties, units, users, type PaymentMethod } from "@/db/schema";
import { addDays, addPeriod, diffDays, dueDateFor, formatLongDate, money, periodOf, formatMonth } from "@/lib/format";
import { chargeStatus, lateFeeCents } from "@/lib/rent-status";
import { bumpVersion, demoTimestamp, getAutomation, getDemoDate, getGeneral, logActivity, newId, notify, prettyLink, setSetting, shortCode } from "./core";

const firstName = (n: string) => n.split(" ")[0];

/** Unit name as a tenant reads it, e.g. "Unit G-04 at Lakeside Commons Plaza" or "1208 Oak Hollow Dr". */
export function placeName(p: { name: string; kind: string }, u: { label: string }) {
  return p.kind === "plaza" ? `${u.label} at ${p.name}` : p.name;
}

async function activeLeaseRows(db: DB) {
  return db
    .select({ lease: leases, unit: units, property: properties, tenant: users })
    .from(leases)
    .innerJoin(units, eq(units.id, leases.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .innerJoin(users, eq(users.id, leases.tenantId))
    .where(inArray(leases.status, ["active", "ending", "upcoming"]));
}

/** Next invoice numbers for a period: INV-202612-0001, INV-202612-0002 … */
export async function invoiceCounter(db: DB) {
  const rows = await db.select({ no: charges.invoiceNo }).from(charges).where(sql`${charges.invoiceNo} IS NOT NULL`);
  const max = new Map<string, number>();
  for (const r of rows) {
    const [, ym, n] = r.no!.split("-");
    max.set(ym!, Math.max(max.get(ym!) ?? 0, Number(n)));
  }
  return (period: string) => {
    const ym = period.replace("-", "");
    const next = (max.get(ym) ?? 0) + 1;
    max.set(ym, next);
    return `INV-${ym}-${String(next).padStart(4, "0")}`;
  };
}

/**
 * Creates the rent charge for each active lease once its due date is 10 days away, numbers it as an
 * invoice and sends the invoice to the tenant (email, plus SMS / WhatsApp where they opted in).
 */
export async function ensureUpcomingCharges(db: DB, day: string, opts: { quiet?: boolean } = {}) {
  const [rows, auto] = await Promise.all([activeLeaseRows(db), getAutomation(db)]);
  if (rows.length === 0) return 0;
  // The charge must exist before the first message about it goes out.
  const window = Math.max(auto.invoice.on ? auto.invoice.daysBefore : 10, auto.preReminder.on ? auto.preReminder.daysBefore : 0, 1);
  const existing = await db
    .select({ leaseId: charges.leaseId, period: charges.period })
    .from(charges)
    .where(and(eq(charges.type, "rent"), inArray(charges.leaseId, rows.map((r) => r.lease.id))));
  const have = new Set(existing.map((e) => `${e.leaseId}:${e.period}`));

  const nextInvoice = await invoiceCounter(db);
  const toInsert: (typeof charges.$inferInsert)[] = [];
  const invoices: { charge: typeof charges.$inferInsert; row: (typeof rows)[number] }[] = [];
  for (const row of rows) {
    const { lease, unit, property } = row;
    for (const offset of [0, 1]) {
      const period = addPeriod(periodOf(day), offset);
      const due = dueDateFor(period, lease.dueDay);
      if (due < lease.startDate || due > (lease.moveOutDate ?? lease.endDate)) continue;
      if (diffDays(due, day) > window) continue;
      if (have.has(`${lease.id}:${period}`)) continue;
      have.add(`${lease.id}:${period}`);
      const charge = {
        id: newId("c_"),
        leaseId: lease.id,
        type: "rent" as const,
        period,
        description: `${formatMonth(period)} rent · ${placeName(property, unit)}`,
        amountCents: lease.monthlyRentCents,
        dueDate: due,
        invoiceNo: nextInvoice(period),
        invoiceSentOn: day,
      };
      toInsert.push(charge);
      invoices.push({ charge, row });
    }
  }
  if (toInsert.length) await db.insert(charges).values(toInsert);
  if (!opts.quiet && auto.invoice.on) for (const { charge, row } of invoices) await sendInvoice(db, charge, row, day);
  return toInsert.length;
}

/** The monthly invoice: this month's rent plus anything still owed from before. */
async function sendInvoice(
  db: DB,
  charge: typeof charges.$inferInsert,
  row: Awaited<ReturnType<typeof activeLeaseRows>>[number],
  day: string,
) {
  const { lease, unit, property, tenant } = row;
  const earlier = await db
    .select({ total: sql<number>`COALESCE(SUM(${charges.amountCents} - ${charges.paidCents}), 0)` })
    .from(charges)
    .where(and(eq(charges.leaseId, lease.id), sql`${charges.id} <> ${charge.id}`, sql`${charges.dueDate} < ${charge.dueDate}`, lt(charges.paidCents, charges.amountCents)));
  const previous = Number(earlier[0]?.total ?? 0);
  const total = charge.amountCents + previous;
  const place = placeName(property, unit);
  const link = `renter/invoice/${charge.id}`;
  const at = demoTimestamp(day, "08:30:00");
  await notify(db, {
    to: tenant,
    channels: ["email"],
    template: "rent_invoice",
    subject: `Invoice ${charge.invoiceNo}: ${formatMonth(charge.period)} rent, due ${formatLongDate(charge.dueDate)}`,
    body: `Hi ${firstName(tenant.name)}, your invoice for ${place} is ready. ${formatMonth(charge.period)} rent: ${money(charge.amountCents)}.${previous > 0 ? ` Previous balance: ${money(previous)}.` : ""} Total due ${formatLongDate(charge.dueDate)}: ${money(total)}. Pay online by card or bank transfer from the link below.`,
    link,
    linkLabel: "View & pay invoice",
    at,
  });
  if (!tenant.smsOptIn && !tenant.whatsappOptIn) return; // they already have the email
  await notify(db, {
    to: tenant,
    channels: ["sms", "whatsapp"],
    template: "rent_invoice_sms",
    body: `RentFlow invoice ${charge.invoiceNo}: ${money(total)} due ${formatLongDate(charge.dueDate)} for ${place}. View & pay: ${prettyLink(`renter/pay/${charge.id}`)}`,
    link,
    linkLabel: "View invoice",
    at,
  });
}

/** Small deterministic hash, so simulated tenants behave the same way on every run. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/**
 * Background tenants (everyone except the story characters and tenants the visitor adds)
 * pay on their own as the demo clock moves: most around the due date, about 1 in 10 late.
 */
async function simulateBackgroundPayments(db: DB, day: string) {
  const open = await db
    .select({ charge: charges, property: properties, tenant: users })
    .from(charges)
    .innerJoin(leases, eq(leases.id, charges.leaseId))
    .innerJoin(units, eq(units.id, leases.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .innerJoin(users, eq(users.id, leases.tenantId))
    .where(and(lt(charges.paidCents, charges.amountCents), eq(users.featured, false), inArray(leases.status, ["active", "ending", "upcoming"])));

  let count = 0;
  let total = 0;
  for (const { charge, property } of open) {
    const x = hash(charge.id);
    const offset = charge.type === "rent" ? (x < 0.9 ? Math.floor(x * 7.7) - 4 : property.graceDays + 1 + Math.floor((x - 0.9) * 40)) : 0;
    if (day < addDays(charge.dueDate, offset)) continue;
    const r = await recordPayment(db, {
      chargeId: charge.id,
      amountCents: charge.amountCents - charge.paidCents,
      method: x < 0.5 ? "card" : "ach",
      notifyOwner: false,
    });
    count += 1;
    total += r.amount;
  }
  return { count, total };
}

/** One day of automation: reminders before / on the due date, then late fees after the grace period. */
export async function runAutomationForDay(db: DB, day: string) {
  await ensureUpcomingCharges(db, day);
  const [auto, general] = await Promise.all([getAutomation(db), getGeneral(db)]);
  const at = demoTimestamp(day, `${general.sendTime}:00`);
  // Quiet weekends: reminders wait for Monday. Late fees still follow the lease.
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const quiet = general.quietWeekends && (weekday === 0 || weekday === 6);
  const paid = await simulateBackgroundPayments(db, day);

  const open = await db
    .select({ charge: charges, lease: leases, unit: units, property: properties, tenant: users })
    .from(charges)
    .innerJoin(leases, eq(leases.id, charges.leaseId))
    .innerJoin(units, eq(units.id, leases.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .innerJoin(users, eq(users.id, leases.tenantId))
    .where(and(eq(charges.type, "rent"), lt(charges.paidCents, charges.amountCents), inArray(leases.status, ["active", "ending", "upcoming"])));

  const lateByOwner = new Map<string, { count: number; cents: number }>();

  for (const { charge, lease, unit, property, tenant } of open) {
    const balance = charge.amountCents - charge.paidCents;
    const untilDue = diffDays(charge.dueDate, day);
    const place = placeName(property, unit);
    const link = `renter/pay/${charge.id}`;
    const name = firstName(tenant.name);

    if (auto.preReminder.on && !quiet && !charge.reminderPreSent && untilDue > 0 && untilDue <= auto.preReminder.daysBefore) {
      await notify(db, {
        to: tenant,
        channels: ["sms", "whatsapp"],
        template: "rent_reminder_pre",
        body: `Hi ${name}, a reminder that your rent of ${money(balance)} for ${place} is due ${formatLongDate(charge.dueDate)}. Pay here: ${prettyLink(link)}. Reply STOP to opt out.`,
        link,
        linkLabel: "Pay rent",
        at,
      });
      await db.update(charges).set({ reminderPreSent: true }).where(eq(charges.id, charge.id));
    }

    if (auto.dueDay.on && !quiet && !charge.reminderDueSent && untilDue <= 0 && -untilDue <= property.graceDays) {
      await notify(db, {
        to: tenant,
        channels: ["sms", "whatsapp"],
        template: "rent_reminder_due",
        body: `Hi ${name}, your rent of ${money(balance)} for ${place} is due today. Pay in under a minute: ${prettyLink(link)}`,
        link,
        linkLabel: "Pay rent",
        at,
      });
      await db.update(charges).set({ reminderDueSent: true, reminderPreSent: true }).where(eq(charges.id, charge.id));
    }

    if (!charge.lateNoticeSent && -untilDue > property.graceDays) {
      const fee = auto.lateFee.on ? lateFeeCents(lease.monthlyRentCents, property) : 0;
      const feeId = newId("c_");
      if (fee > 0) await db.insert(charges).values({
        id: feeId,
        leaseId: lease.id,
        type: "late_fee",
        period: charge.period,
        description: `Late fee · ${formatMonth(charge.period)} rent`,
        amountCents: fee,
        dueDate: day,
        reminderPreSent: true,
        reminderDueSent: true,
        lateNoticeSent: true,
      });
      await db
        .update(charges)
        .set({ lateNoticeSent: true, reminderDueSent: true, reminderPreSent: true })
        .where(eq(charges.id, charge.id));
      if (auto.lateNotice.on) await notify(db, {
        to: tenant,
        channels: ["sms", "whatsapp", "email"],
        template: "rent_late_notice",
        subject: `Late notice: ${formatMonth(charge.period)} rent`,
        body: `Hi ${name}, your ${formatMonth(charge.period)} rent for ${place} is ${-untilDue} days late.${fee ? ` A late fee of ${money(fee)} has been added under your lease.` : ""} Balance now ${money(balance + fee)}. Pay here: ${prettyLink(link)}`,
        link,
        linkLabel: "Pay now",
        at,
      });
      if (fee) await logActivity(db, { kind: "late_fee", text: `Late fee of ${money(fee)} added for ${tenant.name} (${place})`, at });
      const agg = lateByOwner.get(property.ownerId) ?? { count: 0, cents: 0 };
      agg.count += 1;
      agg.cents += balance + fee;
      lateByOwner.set(property.ownerId, agg);
    }

    // Balance reminder 2 days after a partial payment, while it's still within the grace period.
    if (auto.balance.on && !quiet && charge.balanceReminderOn && !charge.balanceReminderSent && day >= charge.balanceReminderOn && charge.paidCents > 0 && -untilDue <= property.graceDays) {
      await notify(db, {
        to: tenant,
        channels: ["sms", "whatsapp"],
        template: "rent_balance_reminder",
        body: `Hi ${name}, thanks for paying ${money(charge.paidCents)} towards ${formatMonth(charge.period)} rent for ${place}. ${money(balance)} is still due ${untilDue > 0 ? `by ${formatLongDate(charge.dueDate)}` : "now"}. Pay the rest here: ${prettyLink(link)}`,
        link,
        linkLabel: "Pay the rest",
        at,
      });
      await db.update(charges).set({ balanceReminderSent: true }).where(eq(charges.id, charge.id));
    }

    // Overdue follow-ups after the late notice, on the schedule set in Settings.
    const lateNoticeDay = addDays(charge.dueDate, property.graceDays + 1);
    if (auto.followUps.on && !quiet && charge.lateNoticeSent && charge.followUpsSent < auto.followUps.max && diffDays(day, charge.lastFollowUpOn ?? lateNoticeDay) >= auto.followUps.everyDays) {
      const owed = await db
        .select({ total: sql<number>`COALESCE(SUM(${charges.amountCents} - ${charges.paidCents}), 0)` })
        .from(charges)
        .where(and(eq(charges.leaseId, lease.id), sql`${charges.dueDate} <= ${day}`, lt(charges.paidCents, charges.amountCents)));
      const total = Number(owed[0]?.total ?? balance);
      const n = charge.followUpsSent + 1;
      const final = n >= auto.followUps.max;
      const daysLate = -untilDue;
      await notify(db, {
        to: tenant,
        channels: final ? ["sms", "whatsapp", "email"] : ["sms", "whatsapp"],
        template: final ? "rent_overdue_final" : "rent_overdue_followup",
        subject: final ? `Final reminder: ${formatMonth(charge.period)} rent is ${daysLate} days late` : undefined,
        body: `Hi ${name}, your ${formatMonth(charge.period)} rent for ${place} is ${daysLate} days late. Total owed, late fees included: ${money(total)}.${final ? " This is the last automatic reminder; your landlord has been notified and will contact you." : ""} Pay here: ${prettyLink(link)}`,
        link,
        linkLabel: "Pay now",
        at,
      });
      await db.update(charges).set({ followUpsSent: n, lastFollowUpOn: day }).where(eq(charges.id, charge.id));
      if (final) {
        const owner = (await db.select().from(users).where(eq(users.id, property.ownerId)).limit(1))[0];
        if (owner) {
          await notify(db, {
            to: owner,
            channels: ["app", "email"],
            template: "owner_final_reminder",
            subject: `Final reminder sent: ${tenant.name}`,
            body: `${place} · ${daysLate} days late · ${money(total)} owed. Automatic reminders have stopped; consider calling ${tenant.phone}.`,
            link: "/dashboard/rent?status=overdue",
            linkLabel: "View overdue rent",
            at,
          });
        }
      }
    }
  }

  // One daily summary for payments from background tenants, instead of an alert per payment.
  if (paid.count > 0) {
    const owner = (await db.select().from(users).where(eq(users.role, "owner")).limit(1))[0];
    if (owner) {
      await notify(db, {
        to: owner,
        channels: ["app"],
        template: "owner_daily_payments",
        subject: `${paid.count} ${paid.count === 1 ? "payment" : "payments"} received · ${money(paid.total)}`,
        body: `Tenants paid ${money(paid.total)} on ${formatLongDate(day)}. Receipts were sent to each of them automatically.`,
        link: "/dashboard/rent",
        linkLabel: "Open rent",
        at: demoTimestamp(day, "20:00:00"),
      });
    }
  }

  // Owner alert for anything that became overdue today.
  if (lateByOwner.size) {
    const owners = await db.select().from(users).where(inArray(users.id, [...lateByOwner.keys()]));
    for (const owner of owners) {
      const agg = lateByOwner.get(owner.id)!;
      await notify(db, {
        to: owner,
        channels: ["app", "email"],
        template: "owner_overdue_alert",
        subject: `${agg.count} rent ${agg.count === 1 ? "payment is" : "payments are"} now overdue`,
        body: `${agg.count} ${agg.count === 1 ? "tenant has" : "tenants have"} passed the grace period. ${money(agg.cents)} is now overdue, late fees included. Reminders and late notices were sent automatically.`,
        link: "/dashboard/rent?status=overdue",
        linkLabel: "View overdue rent",
        at,
      });
    }
  }
}

export async function advanceClock(db: DB, days: number) {
  const { leaseLifecycleForDay } = await import("./renewals"); // lazy: renewals.ts imports this module
  const from = await getDemoDate(db);
  let day = from;
  for (let i = 0; i < days; i++) {
    day = addDays(day, 1);
    await setSetting(db, "demo_date", day);
    await leaseLifecycleForDay(db, day); // end leases and start renewals before rent runs
    await runAutomationForDay(db, day);
  }
  await bumpVersion(db);
  return day;
}

/** Records a payment (online from the phone, or cash / check logged by the owner) and sends receipts. */
export async function recordPayment(
  db: DB,
  input: { chargeId: string; amountCents: number; method: PaymentMethod; reference?: string; actorId?: string; notifyOwner?: boolean },
) {
  const rows = await db
    .select({ charge: charges, lease: leases, unit: units, property: properties, tenant: users })
    .from(charges)
    .innerJoin(leases, eq(leases.id, charges.leaseId))
    .innerJoin(units, eq(units.id, leases.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .innerJoin(users, eq(users.id, leases.tenantId))
    .where(eq(charges.id, input.chargeId))
    .limit(1);
  const row = rows[0];
  if (!row) throw new Error("Charge not found");
  const { charge, lease, unit, property, tenant } = row;

  const balanceBefore = charge.amountCents - charge.paidCents;
  if (balanceBefore <= 0) throw new Error("This charge is already paid.");
  const amount = Math.min(Math.max(Math.round(input.amountCents), 1), balanceBefore);

  const day = await getDemoDate(db);
  const at = demoTimestamp(day);
  const receiptNo = `RF-${day.replace(/-/g, "").slice(2)}-${shortCode(4)}`;
  const paymentId = newId("p_");

  await db.insert(payments).values({
    id: paymentId,
    chargeId: charge.id,
    leaseId: lease.id,
    tenantId: tenant.id,
    amountCents: amount,
    method: input.method,
    reference: input.reference ?? null,
    receiptNo,
    paidOn: day,
  });
  await db
    .update(charges)
    .set({
      paidCents: sql`${charges.paidCents} + ${amount}`,
      // A partial rent payment schedules a reminder for the rest 2 days later.
      ...(charge.type === "rent" && balanceBefore - amount > 0 ? { balanceReminderOn: addDays(day, (await getAutomation(db)).balance.afterDays), balanceReminderSent: false } : {}),
    })
    .where(eq(charges.id, charge.id));

  // Total still owed on this lease after the payment.
  const owed = await db
    .select({ total: sql<number>`COALESCE(SUM(${charges.amountCents} - ${charges.paidCents}), 0)` })
    .from(charges)
    .where(and(eq(charges.leaseId, lease.id), sql`${charges.dueDate} <= ${addDays(day, 10)}`));
  const remaining = Number(owed[0]?.total ?? 0);
  const place = placeName(property, unit);
  const methodLabel = { card: "card", ach: "bank transfer (ACH)", cash: "cash", check: "check", deposit: "security deposit" }[input.method];

  await notify(db, {
    to: tenant,
    channels: ["email"],
    template: "payment_receipt",
    subject: `Receipt ${receiptNo}: ${money(amount)} received`,
    body: `Thanks, ${firstName(tenant.name)}. We received ${money(amount)} by ${methodLabel} for ${place} on ${formatLongDate(day)}, applied to: ${charge.description.split(" · ")[0]}. Remaining balance: ${money(remaining)}. Receipt no. ${receiptNo}.`,
    link: `renter/receipt/${paymentId}`,
    linkLabel: "View receipt",
    at,
  });
  await notify(db, {
    to: tenant,
    channels: ["sms", "whatsapp"],
    template: "payment_receipt_sms",
    body: `RentFlow: payment of ${money(amount)} received for ${place}. Balance: ${money(remaining)}. Receipt ${receiptNo} sent to your email.`,
    link: `renter/receipt/${paymentId}`,
    linkLabel: "View receipt",
    at,
  });

  const after = { ...charge, paidCents: charge.paidCents + amount };
  // A damage invoice paid in full closes its move-out comparison.
  if (charge.type === "damage" && after.paidCents >= after.amountCents) {
    await db.update(conditionReports).set({ status: "settled", settledOn: day }).where(eq(conditionReports.chargeId, charge.id));
  }
  const status = chargeStatus(after, property.graceDays, day);
  const owner = input.notifyOwner === false ? undefined : (await db.select().from(users).where(eq(users.id, property.ownerId)).limit(1))[0];
  if (owner) {
    await notify(db, {
      to: owner,
      channels: ["app"],
      template: "owner_payment_received",
      subject: `${tenant.name} paid ${money(amount)}`,
      body: `${place} · ${status === "paid" ? "paid in full" : `${money(after.amountCents - after.paidCents)} still owed on this charge`} · by ${methodLabel}.`,
      link: `/dashboard/rent`,
      linkLabel: "Open rent",
      at,
    });
  }
  await logActivity(db, {
    actorId: input.actorId ?? tenant.id,
    kind: "payment",
    text: `${tenant.name} paid ${money(amount)} by ${methodLabel} for ${place}`,
    at,
  });
  await bumpVersion(db);
  return { paymentId, receiptNo, amount, remaining };
}

/** Manual "Send reminder" from the owner's rent page. */
export async function sendManualReminder(db: DB, chargeId: string, actorId: string) {
  const rows = await db
    .select({ charge: charges, unit: units, property: properties, tenant: users })
    .from(charges)
    .innerJoin(leases, eq(leases.id, charges.leaseId))
    .innerJoin(units, eq(units.id, leases.unitId))
    .innerJoin(properties, eq(properties.id, units.propertyId))
    .innerJoin(users, eq(users.id, leases.tenantId))
    .where(eq(charges.id, chargeId))
    .limit(1);
  const row = rows[0];
  if (!row) throw new Error("Charge not found");
  const { charge, unit, property, tenant } = row;
  const day = await getDemoDate(db);
  const balance = charge.amountCents - charge.paidCents;
  if (balance <= 0) return;
  const late = diffDays(day, charge.dueDate);
  const link = `renter/pay/${charge.id}`;
  const when =
    late > 0 ? `was due ${formatLongDate(charge.dueDate)} (${late} ${late === 1 ? "day" : "days"} ago)` : `is due ${formatLongDate(charge.dueDate)}`;
  await notify(db, {
    to: tenant,
    channels: ["sms", "whatsapp"],
    template: "rent_reminder_manual",
    body: `Hi ${firstName(tenant.name)}, a friendly reminder from ${placeName(property, unit)}: ${money(balance)} for ${charge.description.split(" · ")[0]} ${when}. Pay here: ${prettyLink(link)}`,
    link,
    linkLabel: "Pay now",
    at: demoTimestamp(day),
  });
  await logActivity(db, { actorId, kind: "reminder", text: `Reminder sent to ${tenant.name} for ${money(balance)}`, at: demoTimestamp(day) });
  await bumpVersion(db);
}
