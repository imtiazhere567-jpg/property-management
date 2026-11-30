import "server-only";
import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { leases, renewalOffers, users } from "@/db/schema";
import { demoTimestamp, notify } from "@/lib/server/core";

/* Renewal story: John has an offer waiting, Maria just hit the 90-day mark, Emily is moving out. */
export async function seedRenewals(db: DB, ctx: { leaseByKey: Record<string, string>; unitIdByKey: Record<string, string> }) {
  const john = ctx.leaseByKey["907 Willow Creek Rd"]!;
  const maria = ctx.leaseByKey["518 Bluebonnet Way"]!;
  const emily = ctx.leaseByKey["Palm Court Plaza|1-02"]!;
  const at = (d: string, t: string) => demoTimestamp(d, t);

  await db.update(leases).set({ reminder90Sent: true, reminder60Sent: true }).where(eq(leases.id, john));
  await db.update(leases).set({ reminder90Sent: true }).where(eq(leases.id, maria));
  await db.update(leases).set({ reminder90Sent: true, reminder60Sent: true, moveOutDate: "2026-12-31" }).where(eq(leases.id, emily));

  await db.insert(renewalOffers).values({
    id: "o_john",
    leaseId: john,
    newRentCents: 185_000,
    newStartDate: "2027-01-15",
    newEndDate: "2028-01-14",
    months: 12,
    status: "sent",
    sentOn: "2026-11-20",
    createdAt: at("2026-11-20", "10:30:00"),
  });

  const U = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0]!;
  const [johnUser, owner] = await Promise.all([U("u_john"), U("u_owner")]);
  await notify(db, {
    to: johnUser,
    channels: ["whatsapp", "sms"],
    template: "renewal_offer",
    body: "Hi John, your lease for 907 Willow Creek Rd ends January 14. We'd like to offer you a 12-month renewal at $1,850/month (+$50). Renew, move out or let's talk: rentflow.app/renew/ohnjoh",
    link: "renter/renewal/o_john",
    linkLabel: "See offer",
    at: at("2026-11-20", "10:30:00"),
  });
  await notify(db, {
    to: johnUser,
    channels: ["email"],
    template: "renewal_offer_email",
    subject: "Renewal offer for 907 Willow Creek Rd",
    body: "Hi John, your current lease ends on Jan 14, 2027. We'd love for you to stay: a 12-month renewal from Jan 15, 2027 to Jan 14, 2028 at $1,850/month (+$50). Open the offer to renew and sign, tell us you're moving out, or ask to talk it over.",
    link: "renter/renewal/o_john",
    linkLabel: "See offer",
    at: at("2026-11-20", "10:30:00"),
  });
  await notify(db, {
    to: owner,
    channels: ["app", "email"],
    template: "owner_renewal_90",
    subject: "90 days left: Maria Lopez's lease",
    body: "518 Bluebonnet Way ends Feb 24, 2027 at $1,875/mo. A good time to send a renewal offer.",
    link: `/dashboard/units/${ctx.unitIdByKey["518 Bluebonnet Way"]}#renewal`,
    linkLabel: "Send renewal offer",
    at: at("2026-11-27", "08:00:00"),
  });
  await notify(db, {
    to: owner,
    channels: ["app"],
    template: "owner_vacancy_alert",
    subject: "Vacancy alert: 1-02 at Palm Court Plaza from Dec 31, 2026",
    body: "Emily Nguyen (Nguyen Family Dental) is moving out on December 31. List the unit early to avoid an empty month.",
    link: `/dashboard/units/${ctx.unitIdByKey["Palm Court Plaza|1-02"]}`,
    linkLabel: "Open unit",
    at: at("2026-11-10", "14:00:00"),
  });
}
