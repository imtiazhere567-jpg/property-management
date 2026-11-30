import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { charges, leases } from "@/db/schema";
import { DashboardChrome } from "@/components/dashboard/header";
import { LiveRefresh } from "@/components/live-refresh";
import { getDemoDate } from "@/lib/server/core";
import { ownerNotifications } from "@/lib/server/portfolio";
import { requireOwner } from "@/lib/server/session";

export default async function DashboardLayout({ children, modal }: LayoutProps<"/dashboard">) {
  const user = await requireOwner();
  const db = await getDb();
  // All header data in one parallel batch.
  const [demoDate, notes, pending, overdue] = await Promise.all([
    getDemoDate(db),
    ownerNotifications(db, user.id, 40),
    db.select({ n: sql<number>`count(*)` }).from(leases).where(eq(leases.status, "sent")),
    // Tenants past the grace period carry an unpaid late fee, so they count as overdue.
    db
      .select({ n: sql<number>`count(distinct ${charges.leaseId})` })
      .from(charges)
      .innerJoin(leases, eq(leases.id, charges.leaseId))
      .where(and(eq(charges.type, "late_fee"), sql`${charges.paidCents} < ${charges.amountCents}`, inArray(leases.status, ["active", "ending"]))),
  ]);

  return (
    <>
      <DashboardChrome
        user={{ name: user.name, avatarColor: user.avatarColor, company: user.company }}
        demoDate={demoDate}
        notifications={notes.slice(0, 15).map((n) => ({
          id: n.id,
          subject: n.subject,
          body: n.body,
          link: n.link,
          sentAt: n.sentAt.toISOString(),
          readAt: n.readAt ? n.readAt.toISOString() : null,
        }))}
        counts={{ overdue: Number(overdue[0]?.n ?? 0), pendingAgreements: Number(pending[0]?.n ?? 0) }}
      >
        {children}
      </DashboardChrome>
      <LiveRefresh />
      {modal}
    </>
  );
}
