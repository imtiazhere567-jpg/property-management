import { boolean, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * RentFlow database schema.
 * Money is always stored in integer cents. Calendar dates are ISO strings (YYYY-MM-DD)
 * so they work the same with the demo clock on every database.
 */

export type Role = "owner" | "manager" | "tenant";
export type PropertyKind = "house" | "plaza" | "shop";
export type UnitType = "house" | "shop" | "office" | "flat";
export type UnitStatus = "vacant" | "agreement_sent" | "rented" | "notice";
/** upcoming = a signed renewal that starts when the current lease ends. */
export type LeaseStatus = "draft" | "sent" | "active" | "ending" | "ended" | "cancelled" | "upcoming";
export type OfferStatus = "sent" | "accepted" | "declined" | "discuss" | "replaced" | "withdrawn";
export type ChargeType = "rent" | "late_fee" | "damage" | "other";
export type PaymentMethod = "card" | "ach" | "cash" | "check" | "deposit";
export type PhotoPhase = "move_in" | "move_out";
export type PhotoSource = "sample" | "upload" | "camera";
/** collecting = taking move-out photos · compared = AI done, owner reviewing · sent = waiting for the tenant */
export type ReportStatus = "collecting" | "compared" | "sent" | "approved" | "disputed" | "settled";
export type AiStatus = "none" | "done" | "sample" | "unavailable" | "failed";
export type Channel = "sms" | "whatsapp" | "email" | "app";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  role: text("role").$type<Role>().notNull(),
  company: text("company"),
  avatarColor: text("avatar_color").notNull().default("#F4EDE3"),
  smsOptIn: boolean("sms_opt_in").notNull().default(true),
  whatsappOptIn: boolean("whatsapp_opt_in").notNull().default(false),
  featured: boolean("featured").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const properties = pgTable("properties", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  kind: text("kind").$type<PropertyKind>().notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  floors: integer("floors"),
  lateFeeType: text("late_fee_type").$type<"flat" | "percent" | "none">().notNull().default("flat"),
  lateFeeValue: integer("late_fee_value").notNull().default(5000), // cents for flat, basis points for percent
  lateFeeCapCents: integer("late_fee_cap_cents"),
  graceDays: integer("grace_days").notNull().default(3),
  depositReturnDays: integer("deposit_return_days").notNull().default(30),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const units = pgTable(
  "units",
  {
    id: text("id").primaryKey(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    unitType: text("unit_type").$type<UnitType>().notNull(),
    floor: integer("floor"),
    sizeSqft: integer("size_sqft"),
    bedrooms: integer("bedrooms"),
    bathrooms: integer("bathrooms"),
    marketRentCents: integer("market_rent_cents").notNull(),
    status: text("status").$type<UnitStatus>().notNull().default("vacant"),
  },
  (t) => [index("units_property_idx").on(t.propertyId)],
);

export const leases = pgTable(
  "leases",
  {
    id: text("id").primaryKey(),
    unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => users.id),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    monthlyRentCents: integer("monthly_rent_cents").notNull(),
    depositCents: integer("deposit_cents").notNull(),
    dueDay: integer("due_day").notNull().default(1),
    status: text("status").$type<LeaseStatus>().notNull().default("draft"),
    signToken: text("sign_token"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    signatureName: text("signature_name"),
    signatureImage: text("signature_image"),
    renewedFromId: text("renewed_from_id"), // set on a renewal lease
    reminder90Sent: boolean("reminder_90_sent").notNull().default(false),
    reminder60Sent: boolean("reminder_60_sent").notNull().default(false),
    moveOutDate: text("move_out_date"), // set when the tenant gives notice
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("leases_unit_idx").on(t.unitId), index("leases_tenant_idx").on(t.tenantId)],
);

export const charges = pgTable(
  "charges",
  {
    id: text("id").primaryKey(),
    leaseId: text("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    type: text("type").$type<ChargeType>().notNull(),
    period: text("period").notNull(), // YYYY-MM
    description: text("description").notNull(),
    amountCents: integer("amount_cents").notNull(),
    paidCents: integer("paid_cents").notNull().default(0),
    dueDate: text("due_date").notNull(),
    reminderPreSent: boolean("reminder_pre_sent").notNull().default(false),
    reminderDueSent: boolean("reminder_due_sent").notNull().default(false),
    lateNoticeSent: boolean("late_notice_sent").notNull().default(false),
    invoiceNo: text("invoice_no"), // rent charges: INV-202612-0042
    invoiceSentOn: text("invoice_sent_on"),
    followUpsSent: integer("follow_ups_sent").notNull().default(0), // overdue follow-ups after the late notice
    lastFollowUpOn: text("last_follow_up_on"),
    balanceReminderOn: text("balance_reminder_on"), // set after a partial payment
    balanceReminderSent: boolean("balance_reminder_sent").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("charges_lease_idx").on(t.leaseId), index("charges_due_idx").on(t.dueDate)],
);

export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    chargeId: text("charge_id").notNull().references(() => charges.id, { onDelete: "cascade" }),
    leaseId: text("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => users.id),
    amountCents: integer("amount_cents").notNull(),
    method: text("method").$type<PaymentMethod>().notNull(),
    reference: text("reference"),
    receiptNo: text("receipt_no").notNull(),
    paidOn: text("paid_on").notNull(), // demo date YYYY-MM-DD
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payments_lease_idx").on(t.leaseId)],
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    recipientId: text("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    channel: text("channel").$type<Channel>().notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    link: text("link"), // in-app deep link, e.g. "renter/pay/<chargeId>"
    linkLabel: text("link_label"),
    template: text("template").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [index("messages_recipient_idx").on(t.recipientId, t.sentAt)],
);

export const activity = pgTable("activity", {
  id: text("id").primaryKey(),
  actorId: text("actor_id"),
  kind: text("kind").notNull(),
  text: text("text").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull(),
});

export const renewalOffers = pgTable(
  "renewal_offers",
  {
    id: text("id").primaryKey(),
    leaseId: text("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    newRentCents: integer("new_rent_cents").notNull(),
    newStartDate: text("new_start_date").notNull(),
    newEndDate: text("new_end_date").notNull(),
    months: integer("months").notNull(),
    status: text("status").$type<OfferStatus>().notNull().default("sent"),
    tenantComment: text("tenant_comment"),
    sentOn: text("sent_on").notNull(),
    respondedOn: text("responded_on"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("renewal_offers_lease_idx").on(t.leaseId)],
);

/** Room photos: the condition at move-in (shared with the agreement) and at move-out. */
export const conditionPhotos = pgTable(
  "condition_photos",
  {
    id: text("id").primaryKey(),
    leaseId: text("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    phase: text("phase").$type<PhotoPhase>().notNull(),
    room: text("room").notNull(), // key, e.g. "kitchen"
    roomLabel: text("room_label").notNull(),
    url: text("url").notNull(), // /demo/rooms/... for samples, data: URL for uploads
    source: text("source").$type<PhotoSource>().notNull(),
    takenOn: text("taken_on").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("condition_photos_lease_idx").on(t.leaseId, t.phase)],
);

/** One move-out comparison: before vs after photos, the damage list and how it was settled. */
export const conditionReports = pgTable(
  "condition_reports",
  {
    id: text("id").primaryKey(),
    number: integer("number").notNull(),
    leaseId: text("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => users.id),
    status: text("status").$type<ReportStatus>().notNull().default("collecting"),
    aiStatus: text("ai_status").$type<AiStatus>().notNull().default("none"),
    aiModel: text("ai_model"),
    aiNote: text("ai_note"),
    depositCents: integer("deposit_cents").notNull(),
    totalCents: integer("total_cents").notNull().default(0),
    settlement: text("settlement").$type<"deposit" | "separate">(),
    chargeId: text("charge_id"),
    tenantComment: text("tenant_comment"),
    startedOn: text("started_on").notNull(),
    comparedOn: text("compared_on"),
    sentOn: text("sent_on"),
    respondedOn: text("responded_on"),
    settledOn: text("settled_on"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("condition_reports_lease_idx").on(t.leaseId), index("condition_reports_unit_idx").on(t.unitId)],
);

export const damageItems = pgTable(
  "damage_items",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull().references(() => conditionReports.id, { onDelete: "cascade" }),
    room: text("room").notNull(),
    roomLabel: text("room_label").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull(),
    kind: text("kind").$type<"damage" | "wear">().notNull(),
    severity: text("severity").$type<"minor" | "moderate" | "major">().notNull(),
    confidence: integer("confidence"),
    costCents: integer("cost_cents").notNull().default(0),
    include: boolean("include").notNull().default(true),
    source: text("source").$type<"ai" | "owner">().notNull().default("ai"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("damage_items_report_idx").on(t.reportId)],
);

/** Key/value settings: demo_date, data_version, seeded_at. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type User = typeof users.$inferSelect;
export type Property = typeof properties.$inferSelect;
export type Unit = typeof units.$inferSelect;
export type Lease = typeof leases.$inferSelect;
export type Charge = typeof charges.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type RenewalOffer = typeof renewalOffers.$inferSelect;
export type ConditionPhoto = typeof conditionPhotos.$inferSelect;
export type ConditionReport = typeof conditionReports.$inferSelect;
export type DamageItem = typeof damageItems.$inferSelect;
