import "server-only";
import { sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  activity,
  charges,
  conditionPhotos,
  conditionReports,
  damageItems,
  leases,
  messages,
  payments,
  properties,
  renewalOffers,
  settings,
  units,
  users,
  type PaymentMethod,
  type PropertyKind,
  type UnitType,
} from "@/db/schema";
import { addDays, addMonths, addPeriod, dueDateFor, formatLongDate, formatMonth, money, periodOf } from "@/lib/format";
import { lateFeeCents } from "@/lib/rent-status";
import { DEFAULT_DEMO_DATE, demoTimestamp, getSetting, notify, prettyLink, setSetting } from "@/lib/server/core";
import { ensureUpcomingCharges } from "@/lib/server/rent";
import { seedRenewals } from "./seed-renewals";
import { seedCondition } from "./seed-condition";

/* Deterministic random numbers, so every reset tells the same story. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TODAY = DEFAULT_DEMO_DATE; // 2026-11-27
const HISTORY_FROM = "2026-06";
const COLORS = ["#F6CFAE", "#CFE0F7", "#E7D6F5", "#D3EDE4", "#F9D9C7", "#FBE9DF", "#E4EEFC", "#FDF1D8", "#E2F5EA", "#EBE2D6"];

type Rules = { lateFeeType: "flat" | "percent"; lateFeeValue: number; lateFeeCapCents: number | null; graceDays: number; depositReturnDays: number };
const TX_HOME: Rules = { lateFeeType: "flat", lateFeeValue: 7500, lateFeeCapCents: null, graceDays: 2, depositReturnDays: 30 };
const COMMERCIAL: Record<string, Rules> = {
  TX: { lateFeeType: "percent", lateFeeValue: 500, lateFeeCapCents: null, graceDays: 5, depositReturnDays: 30 },
  CA: { lateFeeType: "percent", lateFeeValue: 500, lateFeeCapCents: null, graceDays: 5, depositReturnDays: 30 },
  FL: { lateFeeType: "percent", lateFeeValue: 500, lateFeeCapCents: null, graceDays: 5, depositReturnDays: 30 },
  AZ: { lateFeeType: "percent", lateFeeValue: 500, lateFeeCapCents: null, graceDays: 5, depositReturnDays: 14 },
};
const PRICE_FACTOR: Record<string, number> = { TX: 1, CA: 1.5, FL: 1.2, AZ: 1 };
const AREA: Record<string, string> = { Austin: "512", "Round Rock": "512", Pflugerville: "512", "Cedar Park": "512", Leander: "512", Georgetown: "512", "San Diego": "619", Miami: "305", Phoenix: "602", "Santa Monica": "310" };

const HOUSES = [
  { name: "1208 Oak Hollow Dr", city: "Austin", bd: 3, ba: 2, rent: 2150, sqft: 1650 },
  { name: "4415 Cedar Bend Ln", city: "Austin", bd: 4, ba: 3, rent: 2650, sqft: 2240 },
  { name: "907 Willow Creek Rd", city: "Round Rock", bd: 3, ba: 2, rent: 1800, sqft: 1520 },
  { name: "2231 Pecan Grove Ct", city: "Round Rock", bd: 3, ba: 2, rent: 2050, sqft: 1710 },
  { name: "518 Bluebonnet Way", city: "Pflugerville", bd: 3, ba: 2, rent: 1875, sqft: 1580 },
  { name: "3302 Mesa Verde Dr", city: "Cedar Park", bd: 4, ba: 2, rent: 2400, sqft: 2050 },
  { name: "1609 Riverside Ter", city: "Austin", bd: 2, ba: 2, rent: 1800, sqft: 1180 },
  { name: "7720 Sunset Ridge", city: "Leander", bd: 4, ba: 3, rent: 2350, sqft: 2300 },
  { name: "245 Live Oak St", city: "Georgetown", bd: 3, ba: 2, rent: 1900, sqft: 1490 },
  { name: "1150 Magnolia Ave", city: "Georgetown", bd: 3, ba: 2, rent: 2000, sqft: 1600 },
];

const PLAZAS = [
  { name: "Lakeside Commons Plaza", address: "2400 Lakeline Blvd", city: "Austin", state: "TX", floors: [4, 4, 3] },
  { name: "Riverside Retail Plaza", address: "1801 E Palm Valley Blvd", city: "Round Rock", state: "TX", floors: [5, 4] },
  { name: "Harbor Point Plaza", address: "3150 Rosecrans St", city: "San Diego", state: "CA", floors: [4, 3, 3] },
  { name: "Palm Court Plaza", address: "8840 SW 72nd St", city: "Miami", state: "FL", floors: [4, 4] },
  { name: "Sunbelt Business Plaza", address: "4520 N 16th St", city: "Phoenix", state: "AZ", floors: [3, 3, 3, 3] },
];

const SHOPS = [
  { name: "Main Street Corner Shop", address: "110 S Main St", city: "Georgetown", state: "TX", rent: 2800, sqft: 1300 },
  { name: "Ocean Ave Boutique", address: "1420 Ocean Ave", city: "Santa Monica", state: "CA", rent: 4200, sqft: 1100 },
  { name: "Coral Way Shop", address: "2150 Coral Way", city: "Miami", state: "FL", rent: 3100, sqft: 1250 },
];

const VACANT = new Set(["1150 Magnolia Ave", "Lakeside Commons Plaza|2-03", "Riverside Retail Plaza|1-04", "Harbor Point Plaza|2-03", "Palm Court Plaza|1-04", "Sunbelt Business Plaza|3-02", "Sunbelt Business Plaza|3-03", "Sunbelt Business Plaza|G-03"]);

const RESIDENTS = ["Olivia Bennett", "Marcus Hill", "Priya Shah", "Daniel Reyes", "Hannah Cole", "Samuel Ortiz", "Grace Turner"];
const RETAIL = ["Bean & Leaf Café", "Lone Star Cuts", "Sunrise Nails & Spa", "Fresh Fold Laundry", "Paper Moon Books", "Taco Norte", "Green Leaf Pharmacy", "Pixel Phone Repair", "Bloom & Stem Florist", "Iron Temple Fitness", "Golden Wok Kitchen", "Petal & Thread Boutique", "Mesa Vision Optical", "Crumb Bakery", "Cycle Works Bikes", "Happy Paws Pet Supply", "The Mail Hub", "Sweet Scoop Ice Cream", "Coastline Surf Shop", "Velvet Brow Studio", "Spice Route Grocery", "QuickFix Shoe Repair", "Little Sprouts Toys"];
const OFFICE = ["Summit Insurance Agency", "Bright Path Tutoring", "Keystone Realty Group", "Northstar Physical Therapy", "Clearview Law Office", "Blue Oak Chiropractic", "Atlas Tax Services", "Lumen Web Studio", "Harbor Family Clinic", "Pinnacle Staffing", "Cedar Counseling Center", "Rio Grande Travel", "Vector Engineering", "Sage Wellness Med Spa", "Ironwood Financial Planning", "Polaris IT Solutions", "Mosaic Architecture", "Redline Driving School", "True North Notary", "Willow Pediatrics", "Crescent Title Co.", "Bayside Hearing Center"];
const FIRST = ["James", "Sofia", "Michael", "Ava", "David", "Isabella", "Chris", "Mia", "Robert", "Lucy", "Anthony", "Nora", "Brian", "Zoe", "Victor", "Chloe", "Tyler", "Leah", "Omar", "Ruby", "Jason", "Elena", "Kyle", "Maya"];
const LAST = ["Walker", "Patel", "Garcia", "Kim", "Johnson", "Nguyen", "Martinez", "Davis", "Wilson", "Lee", "Thompson", "Rivera", "Clark", "Lewis", "Young", "Allen", "King", "Scott", "Green", "Adams", "Baker", "Nelson", "Hall", "Perez"];

/** Named tenants the demo story is built around. */
const FEATURED: Record<string, { name: string; company?: string; email: string; dueDay?: number; sms: boolean; wa: boolean; start?: string; end?: string }> = {
  "907 Willow Creek Rd": { name: "John Carter", email: "john.carter@example.com", dueDay: 15, sms: true, wa: true, start: "2026-01-15", end: "2027-01-14" },
  "518 Bluebonnet Way": { name: "Maria Lopez", email: "maria.lopez@example.com", dueDay: 25, sms: true, wa: false, start: "2026-02-25", end: "2027-02-24" },
  "Lakeside Commons Plaza|1-02": { name: "Aisha Khan", company: "Khan & Co. Accounting", email: "aisha@khanco.example.com", dueDay: 1, sms: true, wa: true, start: "2025-07-01", end: "2028-06-30" },
  "Harbor Point Plaza|G-02": { name: "Kevin Brooks", company: "Brooks Coffee Co.", email: "kevin@brookscoffee.example.com", dueDay: 1, sms: false, wa: true, start: "2025-04-01", end: "2028-03-31" },
  "Palm Court Plaza|1-02": { name: "Emily Nguyen", company: "Nguyen Family Dental", email: "emily@nguyendental.example.com", dueDay: 1, sms: true, wa: true, start: "2024-01-01", end: "2026-12-31" },
  "Sunbelt Business Plaza|1-01": { name: "Rachel Adams", company: "Desert Bloom Dental", email: "rachel@desertbloom.example.com", dueDay: 1, sms: true, wa: false, start: "2025-09-01", end: "2028-08-31" },
};

/** Bump when the demo story changes; databases on an older version are reseeded automatically. */
const SEED_VERSION = "7";

export async function ensureSeeded(db: DB) {
  if ((await getSetting(db, "seed_version")) === SEED_VERSION) return;
  if (await getSetting(db, "seeded_at")) await resetDemo(db);
  else await seedDemo(db);
}

export async function resetDemo(db: DB) {
  // Children first; the tables are small so plain deletes are fine on both engines.
  for (const t of [damageItems, conditionReports, conditionPhotos, renewalOffers, messages, payments, charges, leases, units, properties, activity, users, settings]) {
    await db.delete(t);
  }
  await seedDemo(db);
}

async function seedDemo(db: DB) {
  const r = rng(20261127);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)]!;
  const round25 = (d: number) => Math.round(d / 25) * 25;
  let phoneSeq = 10;
  const phoneFor = (city: string) => `(${AREA[city] ?? "512"}) 555-${String(100 + phoneSeq++).padStart(4, "0")}`;
  let idSeq = 0;
  const id = (p: string) => `${p}${String(++idSeq).padStart(4, "0")}`;

  /* ---------- Owner ---------- */
  const owner = {
    id: "u_owner",
    name: "Sarah Mitchell",
    email: "sarah@mitchellproperties.example.com",
    phone: "(512) 555-0100",
    role: "owner" as const,
    company: "Mitchell Properties LLC",
    avatarColor: "#F6CFAE",
    smsOptIn: true,
    whatsappOptIn: true,
    featured: true,
  };

  const userRows: (typeof users.$inferInsert)[] = [owner];
  const propRows: (typeof properties.$inferInsert)[] = [];
  const unitRows: (typeof units.$inferInsert & { key: string; city: string; state: string; kind: PropertyKind; propName: string })[] = [];

  /* ---------- Properties & units ---------- */
  HOUSES.forEach((h, i) => {
    const pid = `p_h${i + 1}`;
    propRows.push({ id: pid, ownerId: owner.id, name: h.name, kind: "house", address: h.name, city: h.city, state: "TX", ...TX_HOME });
    unitRows.push({ id: `un_h${i + 1}`, propertyId: pid, label: "House", unitType: "house", bedrooms: h.bd, bathrooms: h.ba, sizeSqft: h.sqft, marketRentCents: h.rent * 100, key: h.name, city: h.city, state: "TX", kind: "house", propName: h.name });
  });
  PLAZAS.forEach((pl, i) => {
    const pid = `p_p${i + 1}`;
    propRows.push({ id: pid, ownerId: owner.id, name: pl.name, kind: "plaza", address: pl.address, city: pl.city, state: pl.state, floors: pl.floors.length, ...COMMERCIAL[pl.state] });
    pl.floors.forEach((count, floor) => {
      for (let n = 1; n <= count; n++) {
        const label = `${floor === 0 ? "G" : floor}-${String(n).padStart(2, "0")}`;
        const type: UnitType = floor === 0 ? "shop" : "office";
        const sqft = type === "shop" ? 900 + Math.floor(r() * 7) * 100 : 600 + Math.floor(r() * 9) * 100;
        const rent = round25(sqft * (type === "shop" ? 2.4 : 1.9) * PRICE_FACTOR[pl.state]);
        unitRows.push({ id: id("un_"), propertyId: pid, label, unitType: type, floor, sizeSqft: sqft, marketRentCents: rent * 100, key: `${pl.name}|${label}`, city: pl.city, state: pl.state, kind: "plaza", propName: pl.name });
      }
    });
  });
  SHOPS.forEach((s, i) => {
    const pid = `p_s${i + 1}`;
    propRows.push({ id: pid, ownerId: owner.id, name: s.name, kind: "shop", address: s.address, city: s.city, state: s.state, ...COMMERCIAL[s.state] });
    unitRows.push({ id: `un_s${i + 1}`, propertyId: pid, label: "Shop", unitType: "shop", sizeSqft: s.sqft, marketRentCents: s.rent * 100, key: s.name, city: s.city, state: s.state, kind: "shop", propName: s.name });
  });

  /* ---------- Tenants & leases ---------- */
  const leaseRows: (typeof leases.$inferInsert)[] = [];
  const ruleOf = (propertyId: string) => propRows.find((p) => p.id === propertyId)! as unknown as Rules;
  let resIdx = 0;
  let retailIdx = 0;
  let officeIdx = 0;
  let contactIdx = 0;
  const leaseByKey: Record<string, string> = {};
  const tenantByKey: Record<string, string> = {};

  for (const u of unitRows) {
    if (u.key === "Riverside Retail Plaza|G-03") continue; // gets a pending agreement below
    if (VACANT.has(u.key)) {
      u.status = "vacant";
      continue;
    }
    const f = FEATURED[u.key];
    const commercial = u.kind !== "house";
    let name: string;
    let company: string | null = null;
    if (f) {
      name = f.name;
      company = f.company ?? null;
    } else if (!commercial) {
      name = RESIDENTS[resIdx++]!;
    } else {
      company = u.unitType === "shop" ? RETAIL[retailIdx++ % RETAIL.length]! : OFFICE[officeIdx++ % OFFICE.length]!;
      // Shift the surname each time the first names wrap around, so no two contacts share a full name.
      name = `${FIRST[contactIdx % FIRST.length]} ${LAST[(contactIdx * 7 + 3 + Math.floor(contactIdx / FIRST.length)) % LAST.length]}`;
      contactIdx++;
    }
    const tid = f ? `u_${name.split(" ")[0]!.toLowerCase()}` : id("u_");
    const slug = (company ?? name).toLowerCase().replace(/[^a-z]+/g, "");
    userRows.push({
      id: tid,
      name,
      email: f?.email ?? `${name.split(" ")[0]!.toLowerCase()}@${slug.slice(0, 14)}.example.com`,
      phone: phoneFor(u.city),
      role: "tenant",
      company,
      avatarColor: pick(COLORS),
      smsOptIn: f ? f.sms : r() > 0.1,
      whatsappOptIn: f ? f.wa : r() > 0.55,
      featured: Boolean(f),
    });

    let start: string;
    let end: string;
    if (f?.start) {
      start = f.start;
      end = f.end!;
    } else if (!commercial) {
      start = `2026-0${1 + Math.floor(r() * 7)}-01`;
      end = addDays(addMonths(start, 12), -1);
    } else {
      const months = Math.floor(r() * 26); // started between Mar 2024 and Apr 2026
      start = addMonths("2024-03-01", months);
      end = addDays(addMonths(start, 36), -1);
    }
    const rent = u.marketRentCents!;
    const lid = id("l_");
    leaseRows.push({
      id: lid,
      unitId: u.id,
      tenantId: tid,
      startDate: start,
      endDate: end,
      monthlyRentCents: rent,
      depositCents: commercial ? rent * 2 : rent,
      dueDay: f?.dueDay ?? (commercial && r() < 0.3 ? 5 : 1),
      status: u.key === "Palm Court Plaza|1-02" ? "ending" : "active",
      signedAt: demoTimestamp(addDays(start, -7), "15:20:00"),
      sentAt: demoTimestamp(addDays(start, -9), "10:05:00"),
      signatureName: name,
    });
    u.status = u.key === "Palm Court Plaza|1-02" ? "notice" : "rented";
    leaseByKey[u.key] = lid;
    tenantByKey[u.key] = tid;
  }

  // Pending agreement: Carlos Ramirez has been sent an agreement and hasn't signed yet.
  const carlosUnit = unitRows.find((u) => u.key === "Riverside Retail Plaza|G-03")!;
  carlosUnit.status = "agreement_sent";
  userRows.push({ id: "u_carlos", name: "Carlos Ramirez", email: "carlos@ramirezphone.example.com", phone: "(512) 555-0188", role: "tenant", company: "Ramirez Phone & Repair", avatarColor: "#CFE0F7", smsOptIn: true, whatsappOptIn: true, featured: true });
  leaseRows.push({
    id: "l_carlos",
    unitId: carlosUnit.id,
    tenantId: "u_carlos",
    startDate: "2026-12-01",
    endDate: "2029-11-30",
    monthlyRentCents: carlosUnit.marketRentCents!,
    depositCents: carlosUnit.marketRentCents! * 2,
    dueDay: 1,
    status: "sent",
    signToken: "CARLOS2026",
    sentAt: demoTimestamp("2026-11-26", "16:40:00"),
  });

  /* ---------- Insert base rows ---------- */
  await db.insert(users).values(userRows);
  await db.insert(properties).values(propRows);
  await db.insert(units).values(
    unitRows.map((u) => ({
      id: u.id, propertyId: u.propertyId, label: u.label, unitType: u.unitType, floor: u.floor ?? null, sizeSqft: u.sizeSqft ?? null,
      bedrooms: u.bedrooms ?? null, bathrooms: u.bathrooms ?? null, marketRentCents: u.marketRentCents, status: u.status ?? "vacant",
    })),
  );
  await db.insert(leases).values(leaseRows);

  /* ---------- Rent history Jun–Nov 2026 ---------- */
  const chargeRows: (typeof charges.$inferInsert)[] = [];
  const paymentRows: (typeof payments.$inferInsert)[] = [];
  const unitById = new Map(unitRows.map((u) => [u.id, u]));
  const methodPick = (): PaymentMethod => {
    const x = r();
    return x < 0.45 ? "card" : x < 0.85 ? "ach" : x < 0.95 ? "check" : "cash";
  };
  let receiptSeq = 1000;
  const special: Record<string, string> = {};
  for (const [k, lid] of Object.entries(leaseByKey)) special[lid] = k;

  for (const l of leaseRows) {
    if (l.status === "sent") continue;
    const u = unitById.get(l.unitId)!;
    const rules = ruleOf(u.propertyId);
    const place = u.kind === "plaza" ? `${u.label} at ${u.propName}` : u.propName;
    for (let p = HISTORY_FROM; p <= periodOf(TODAY); p = addPeriod(p, 1)) {
      const due = dueDateFor(p, l.dueDay!);
      if (due < l.startDate || due > l.endDate || due > TODAY) continue;
      const cid = id("c_");
      const charge = { id: cid, leaseId: l.id, type: "rent" as const, period: p, description: `${formatMonth(p)} rent · ${place}`, amountCents: l.monthlyRentCents, paidCents: 0, dueDate: due, reminderPreSent: true, reminderDueSent: true, lateNoticeSent: false };
      const key = special[l.id];
      const isNov = p === periodOf(TODAY);

      // Story cases for November.
      if (isNov && key === "907 Willow Creek Rd") {
        charge.lateNoticeSent = true;
        chargeRows.push(charge);
        chargeRows.push({ id: "c_john_late", leaseId: l.id, type: "late_fee", period: p, description: `Late fee · ${formatMonth(p)} rent`, amountCents: lateFeeCents(l.monthlyRentCents, rules), dueDate: "2026-11-18", reminderPreSent: true, reminderDueSent: true, lateNoticeSent: true });
        special[`${l.id}:nov`] = cid;
        continue;
      }
      if (isNov && key === "Harbor Point Plaza|G-02") {
        charge.lateNoticeSent = true;
        chargeRows.push(charge);
        chargeRows.push({ id: "c_kevin_late", leaseId: l.id, type: "late_fee", period: p, description: `Late fee · ${formatMonth(p)} rent`, amountCents: lateFeeCents(l.monthlyRentCents, rules), dueDate: "2026-11-07", reminderPreSent: true, reminderDueSent: true, lateNoticeSent: true });
        special[`${l.id}:nov`] = cid;
        continue;
      }
      if (isNov && key === "518 Bluebonnet Way") {
        charge.paidCents = 100_000;
        chargeRows.push(charge);
        paymentRows.push({ id: "p_maria_partial", chargeId: cid, leaseId: l.id, tenantId: l.tenantId, amountCents: 100_000, method: "card", receiptNo: `RF-261124-${receiptSeq++}`, paidOn: "2026-11-24" });
        special[`${l.id}:nov`] = cid;
        continue;
      }
      if (isNov && key === "Sunbelt Business Plaza|1-01") {
        const half = Math.round(l.monthlyRentCents / 2 / 100) * 100;
        charge.paidCents = half;
        charge.lateNoticeSent = true;
        chargeRows.push(charge);
        paymentRows.push({ id: id("p_"), chargeId: cid, leaseId: l.id, tenantId: l.tenantId, amountCents: half, method: "ach", receiptNo: `RF-261103-${receiptSeq++}`, paidOn: "2026-11-03" });
        chargeRows.push({ id: id("c_"), leaseId: l.id, type: "late_fee", period: p, description: `Late fee · ${formatMonth(p)} rent`, amountCents: lateFeeCents(l.monthlyRentCents, rules), dueDate: "2026-11-07", reminderPreSent: true, reminderDueSent: true, lateNoticeSent: true });
        continue;
      }

      // Everyone else paid; about 1 in 12 payments was late and carried a late fee.
      const late = r() < 0.08;
      const offset = late ? rules.graceDays + 1 + Math.floor(r() * 5) : -Math.floor(r() * 5) + (r() < 0.3 ? 1 : 0);
      let paidOn = addDays(due, offset);
      if (paidOn > TODAY) paidOn = TODAY;
      if (paidOn < l.startDate) paidOn = l.startDate;
      charge.paidCents = charge.amountCents;
      charge.lateNoticeSent = late;
      chargeRows.push(charge);
      paymentRows.push({ id: id("p_"), chargeId: cid, leaseId: l.id, tenantId: l.tenantId, amountCents: charge.amountCents, method: methodPick(), receiptNo: `RF-${paidOn.replace(/-/g, "").slice(2)}-${receiptSeq++}`, paidOn });
      if (late) {
        const fee = lateFeeCents(l.monthlyRentCents, rules);
        const fid = id("c_");
        chargeRows.push({ id: fid, leaseId: l.id, type: "late_fee", period: p, description: `Late fee · ${formatMonth(p)} rent`, amountCents: fee, paidCents: fee, dueDate: addDays(due, rules.graceDays + 1), reminderPreSent: true, reminderDueSent: true, lateNoticeSent: true });
        paymentRows.push({ id: id("p_"), chargeId: fid, leaseId: l.id, tenantId: l.tenantId, amountCents: fee, method: "card", receiptNo: `RF-${paidOn.replace(/-/g, "").slice(2)}-${receiptSeq++}`, paidOn });
      }
      if (key) special[`${l.id}:${p}`] = cid;
    }
  }
  for (let i = 0; i < chargeRows.length; i += 200) await db.insert(charges).values(chargeRows.slice(i, i + 200));
  for (let i = 0; i < paymentRows.length; i += 200) await db.insert(payments).values(paymentRows.slice(i, i + 200));

  /* ---------- December charges (due within 10 days) and a few early payers ---------- */
  await ensureUpcomingCharges(db, TODAY, { quiet: true });
  // Every rent charge is an invoice: number them per month, issued 10 days before the due date.
  await db.execute(sql`
    UPDATE charges SET
      invoice_no = 'INV-' || replace(n.period, '-', '') || '-' || lpad(n.rn::text, 4, '0'),
      invoice_sent_on = to_char(n.due_date::date - 10, 'YYYY-MM-DD')
    FROM (SELECT id, period, due_date, row_number() OVER (PARTITION BY period ORDER BY due_date, id) AS rn FROM charges WHERE type = 'rent') n
    WHERE charges.id = n.id
  `);
  const dec = await db.select().from(charges).where(sql`${charges.period} = '2026-12' AND ${charges.type} = 'rent'`);
  const featuredLeases = new Set(Object.entries(leaseByKey).filter(([k]) => FEATURED[k]).map(([, v]) => v));
  const early: (typeof payments.$inferInsert)[] = [];
  for (const c of dec) {
    if (featuredLeases.has(c.leaseId) || r() > 0.18) continue;
    const l = leaseRows.find((x) => x.id === c.leaseId)!;
    const paidOn = addDays(TODAY, -Math.floor(r() * 3));
    early.push({ id: id("p_"), chargeId: c.id, leaseId: c.leaseId, tenantId: l.tenantId, amountCents: c.amountCents, method: methodPick(), receiptNo: `RF-${paidOn.replace(/-/g, "").slice(2)}-${receiptSeq++}`, paidOn });
    await db.update(charges).set({ paidCents: c.amountCents, reminderPreSent: true }).where(sql`${charges.id} = ${c.id}`);
  }
  if (early.length) await db.insert(payments).values(early);

  /* ---------- Message history for the story characters ---------- */
  const U = (uid: string) => {
    const u = userRows.find((x) => x.id === uid)!;
    return { id: u.id!, smsOptIn: u.smsOptIn ?? true, whatsappOptIn: u.whatsappOptIn ?? false };
  };
  const johnLease = leaseByKey["907 Willow Creek Rd"]!;
  const johnNov = special[`${johnLease}:nov`]!;
  const johnPay = `renter/pay/${johnNov}`;
  const at = (d: string, t: string) => demoTimestamp(d, t);

  const johnOct = paymentRows.find((p) => p.leaseId === johnLease && p.paidOn! >= "2026-10-01" && p.paidOn! < "2026-11-01");
  if (johnOct) {
    await notify(db, { to: U("u_john"), channels: ["email"], template: "payment_receipt", subject: `Receipt ${johnOct.receiptNo}: ${money(johnOct.amountCents!)} received`, body: `Thanks, John. We received ${money(johnOct.amountCents!)} for 907 Willow Creek Rd on ${formatLongDate(johnOct.paidOn!)}, applied to: October 2026 rent. Remaining balance: $0. Receipt no. ${johnOct.receiptNo}.`, link: `renter/receipt/${johnOct.id}`, linkLabel: "View receipt", at: at(johnOct.paidOn!, "18:12:00") });
  }
  await notify(db, { to: U("u_john"), channels: ["sms", "whatsapp"], template: "rent_reminder_pre", body: `Hi John, a reminder that your rent of $1,800 for 907 Willow Creek Rd is due November 15. Pay here: ${prettyLink(johnPay)}. Reply STOP to opt out.`, link: johnPay, linkLabel: "Pay rent", at: at("2026-11-12", "09:00:00") });
  await notify(db, { to: U("u_john"), channels: ["sms", "whatsapp"], template: "rent_reminder_due", body: `Hi John, your rent of $1,800 for 907 Willow Creek Rd is due today. Pay in under a minute: ${prettyLink(johnPay)}`, link: johnPay, linkLabel: "Pay rent", at: at("2026-11-15", "09:00:00") });
  await notify(db, { to: U("u_john"), channels: ["sms", "whatsapp", "email"], template: "rent_late_notice", subject: "Late notice: November 2026 rent", body: `Hi John, your November 2026 rent for 907 Willow Creek Rd is 3 days late. A late fee of $75 has been added under your lease. Balance now $1,875. Pay here: ${prettyLink(johnPay)}`, link: johnPay, linkLabel: "Pay now", at: at("2026-11-18", "09:00:00") });
  await notify(db, { to: U("u_john"), channels: ["sms"], template: "rent_reminder_manual", body: `Hi John, a friendly reminder from 907 Willow Creek Rd: $1,875 for November 2026 rent was due November 15 (9 days ago). Pay here: ${prettyLink(johnPay)}`, link: johnPay, linkLabel: "Pay now", at: at("2026-11-24", "11:30:00") });

  const mariaLease = leaseByKey["518 Bluebonnet Way"]!;
  const mariaPay = `renter/pay/${special[`${mariaLease}:nov`]}`;
  await notify(db, { to: U("u_maria"), channels: ["sms"], template: "rent_reminder_pre", body: `Hi Maria, a reminder that your rent of $1,875 for 518 Bluebonnet Way is due November 25. Pay here: ${prettyLink(mariaPay)}. Reply STOP to opt out.`, link: mariaPay, linkLabel: "Pay rent", at: at("2026-11-22", "09:00:00") });
  await notify(db, { to: U("u_maria"), channels: ["email"], template: "payment_receipt", subject: "Receipt: $1,000 received", body: `Thanks, Maria. We received $1,000 by card for 518 Bluebonnet Way on November 24, applied to: November 2026 rent. Remaining balance: $875.`, link: "renter/receipt/p_maria_partial", linkLabel: "View receipt", at: at("2026-11-24", "19:45:00") });
  await notify(db, { to: U("u_maria"), channels: ["sms"], template: "rent_reminder_due", body: `Hi Maria, your rent of $875 for 518 Bluebonnet Way is due today. Pay in under a minute: ${prettyLink(mariaPay)}`, link: mariaPay, linkLabel: "Pay rent", at: at("2026-11-25", "09:00:00") });

  const kevinLease = leaseByKey["Harbor Point Plaza|G-02"]!;
  const kevinPay = `renter/pay/${special[`${kevinLease}:nov`]}`;
  const kevinRent = leaseRows.find((l) => l.id === kevinLease)!.monthlyRentCents;
  await notify(db, { to: U("u_kevin"), channels: ["whatsapp"], template: "rent_reminder_due", body: `Hi Kevin, your rent of ${money(kevinRent)} for G-02 at Harbor Point Plaza is due today. Pay in under a minute: ${prettyLink(kevinPay)}`, link: kevinPay, linkLabel: "Pay rent", at: at("2026-11-01", "09:00:00") });
  await notify(db, { to: U("u_kevin"), channels: ["whatsapp", "email"], template: "rent_late_notice", subject: "Late notice: November 2026 rent", body: `Hi Kevin, your November 2026 rent for G-02 at Harbor Point Plaza is 6 days late. A late fee of ${money(Math.round(kevinRent * 0.05))} has been added under your lease. Pay here: ${prettyLink(kevinPay)}`, link: kevinPay, linkLabel: "Pay now", at: at("2026-11-07", "09:00:00") });

  const carlosRent = carlosUnit.marketRentCents!;
  await notify(db, { to: U("u_carlos"), channels: ["whatsapp", "sms"], template: "agreement_sent", body: `Hi Carlos, your rental agreement for G-03 at Riverside Retail Plaza is ready: ${money(carlosRent)}/month starting December 1. Review and sign it on your phone: ${prettyLink("renter/sign/l_carlos")}`, link: "renter/sign/l_carlos", linkLabel: "Review & sign", at: at("2026-11-26", "16:40:00") });
  await notify(db, { to: U("u_carlos"), channels: ["email"], template: "agreement_sent_email", subject: "Your rental agreement for G-03 at Riverside Retail Plaza", body: `Hi Carlos, please review your rental agreement for G-03 at Riverside Retail Plaza. Rent is ${money(carlosRent)} per month, starting Dec 1, 2026. Open the agreement to read every clause and sign it electronically.`, link: "renter/sign/l_carlos", linkLabel: "Review & sign", at: at("2026-11-26", "16:40:00") });

  const aishaLease = leaseByKey["Lakeside Commons Plaza|1-02"]!;
  const aishaNov = paymentRows.find((p) => p.leaseId === aishaLease && p.paidOn! >= "2026-10-25");
  if (aishaNov) {
    await notify(db, { to: U("u_aisha"), channels: ["email"], template: "payment_receipt", subject: `Receipt ${aishaNov.receiptNo}: ${money(aishaNov.amountCents!)} received`, body: `Thanks, Aisha. We received ${money(aishaNov.amountCents!)} for 1-02 at Lakeside Commons Plaza on ${formatLongDate(aishaNov.paidOn!)}, applied to: November 2026 rent. Remaining balance: $0. Receipt no. ${aishaNov.receiptNo}.`, link: `renter/receipt/${aishaNov.id}`, linkLabel: "View receipt", at: at(aishaNov.paidOn!, "10:02:00") });
  }

  const sarah = U("u_owner");
  await notify(db, { to: sarah, channels: ["app"], template: "owner_overdue_alert", subject: "Kevin Brooks is now overdue", body: "G-02 at Harbor Point Plaza passed the 5-day grace period. A 5% late fee was added and a late notice was sent by WhatsApp and email.", link: "/dashboard/rent?status=overdue", linkLabel: "View overdue rent", at: at("2026-11-07", "09:00:00") });
  await notify(db, { to: sarah, channels: ["app"], template: "owner_overdue_alert", subject: "John Carter is now overdue", body: "907 Willow Creek Rd passed the 2-day grace period. A $75 late fee was added and a late notice was sent.", link: "/dashboard/rent?status=overdue", linkLabel: "View overdue rent", at: at("2026-11-18", "09:00:00") });
  await notify(db, { to: sarah, channels: ["app"], template: "owner_payment_received", subject: "Maria Lopez paid $1,000", body: "518 Bluebonnet Way · $875 still owed on November rent · by card.", link: "/dashboard/rent", linkLabel: "Open rent", at: at("2026-11-24", "19:45:00") });
  await notify(db, { to: sarah, channels: ["app"], template: "agreement_sent", subject: "Agreement sent to Carlos Ramirez", body: "G-03 at Riverside Retail Plaza · waiting for his e-signature.", link: `/dashboard/units/${carlosUnit.id}`, linkLabel: "Open unit", at: at("2026-11-26", "16:40:00") });

  await db.insert(activity).values([
    { id: "a_seed1", actorId: "u_owner", kind: "agreement_sent", text: "Agreement sent to Carlos Ramirez for G-03 at Riverside Retail Plaza", at: at("2026-11-26", "16:40:00") },
    { id: "a_seed2", actorId: "u_maria", kind: "payment", text: "Maria Lopez paid $1,000 by card for 518 Bluebonnet Way", at: at("2026-11-24", "19:45:00") },
    { id: "a_seed3", actorId: null, kind: "late_fee", text: "Late fee of $75 added for John Carter (907 Willow Creek Rd)", at: at("2026-11-18", "09:00:00") },
  ]);

  // Reminder history for the story's November charges (follow-ups every 3 days after the late notice).
  const novRent = (key: string) => sql`${charges.leaseId} = ${leaseByKey[key]!} AND ${charges.type} = 'rent' AND ${charges.period} = '2026-11'`;
  await db.update(charges).set({ followUpsSent: 2, lastFollowUpOn: "2026-11-24" }).where(novRent("907 Willow Creek Rd"));
  await db.update(charges).set({ followUpsSent: 4, lastFollowUpOn: "2026-11-19" }).where(novRent("Harbor Point Plaza|G-02"));
  await db.update(charges).set({ followUpsSent: 4, lastFollowUpOn: "2026-11-19" }).where(novRent("Sunbelt Business Plaza|1-01"));
  await db.update(charges).set({ balanceReminderOn: "2026-11-26", balanceReminderSent: true }).where(novRent("518 Bluebonnet Way"));
  const kevinOwed = money(kevinRent + Math.round(kevinRent * 0.05));
  await notify(db, { to: U("u_john"), channels: ["sms", "whatsapp"], template: "rent_overdue_followup", body: `Hi John, your November 2026 rent for 907 Willow Creek Rd is 6 days late. Total owed, late fees included: $1,875. Pay here: ${prettyLink(johnPay)}`, link: johnPay, linkLabel: "Pay now", at: at("2026-11-21", "09:00:00") });
  await notify(db, { to: U("u_kevin"), channels: ["whatsapp", "email"], template: "rent_overdue_final", subject: "Final reminder: November 2026 rent is 18 days late", body: `Hi Kevin, your November 2026 rent for G-02 at Harbor Point Plaza is 18 days late. Total owed, late fees included: ${kevinOwed}. This is the last automatic reminder; your landlord has been notified and will contact you. Pay here: ${prettyLink(kevinPay)}`, link: kevinPay, linkLabel: "Pay now", at: at("2026-11-19", "09:00:00") });
  await notify(db, { to: sarah, channels: ["app"], template: "owner_final_reminder", subject: "Final reminder sent: Kevin Brooks", body: `G-02 at Harbor Point Plaza · 18 days late · ${kevinOwed} owed. Automatic reminders have stopped; consider calling him.`, link: "/dashboard/rent?status=overdue", linkLabel: "View overdue rent", at: at("2026-11-19", "09:00:00") });

  const unitIdByKey = Object.fromEntries(unitRows.map((u) => [u.key, u.id]));
  await seedRenewals(db, { leaseByKey, unitIdByKey });
  await seedCondition(db);

  await setSetting(db, "demo_date", TODAY);
  await setSetting(db, "data_version", "1");
  await setSetting(db, "seeded_at", new Date().toISOString());
  await setSetting(db, "seed_version", SEED_VERSION);
}
