import Link from "next/link";
import { FileSignature } from "lucide-react";
import { CancelAgreementButton, ResendAgreementButton } from "@/components/dashboard/action-buttons";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Avatar, Badge, ButtonLink, Card, CardHeader, Empty, PageHeader } from "@/components/ui";
import { diffDays, formatDate, money } from "@/lib/format";
import { loadPortfolio } from "@/lib/server/portfolio";

export const metadata = { title: "Agreements" };

export default async function AgreementsPage({ searchParams }: PageProps<"/dashboard/agreements">) {
  const sp = await searchParams;
  const q = param(sp, "q");
  const property = param(sp, "property");
  const p = await loadPortfolio();
  const withLease = p.unitViews.filter((u) => u.lease && u.tenant && matches(q, u.tenant.name, u.tenant.company, u.place) && (!property || u.propertyId === property));
  const sent = withLease.filter((u) => u.lease!.status === "sent");
  const ending = withLease
    .filter((u) => u.lease!.status !== "sent" && diffDays(u.lease!.endDate, p.today) <= 90)
    .sort((a, b) => a.lease!.endDate.localeCompare(b.lease!.endDate));
  const active = withLease.filter((u) => u.lease!.status !== "sent").sort((a, b) => a.place.localeCompare(b.place));
  const activePage = paginate(active, sp, 15);

  return (
    <>
      <PageHeader
        title="Agreements"
        sub="Send agreements by WhatsApp and SMS, track signatures, and see which leases end soon."
        actions={<ButtonLink href="/dashboard/agreements/new" variant="primary"><FileSignature size={16} aria-hidden="true" /> New agreement</ButtonLink>}
      />

      <ListToolbar
        placeholder="Search tenant, business or unit"
        filters={[{ param: "property", label: "Properties", options: p.props.map((x) => ({ value: x.id, label: x.name, description: x.kind })), width: "w-[230px]" }]}
      />
      <Card aria-labelledby="sent-h">
        <CardHeader id="sent-h" title="Waiting for signature" sub="Sent to the tenant's phone, not signed yet" />
        {sent.length === 0 ? (
          <Empty title="No agreements waiting">Send one from any vacant unit.</Empty>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {sent.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-sand-200 p-3.5">
                <Avatar name={u.tenant!.name} color={u.tenant!.avatarColor} />
                <Link href={`/dashboard/units/${u.id}`} className="min-w-[200px] flex-1 hover:underline">
                  <span className="block font-bold">{u.tenant!.company ?? u.tenant!.name} · {u.place}</span>
                  <span className="block text-[13px] text-espresso-500">{money(u.lease!.monthlyRentCents)}/mo from {formatDate(u.lease!.startDate)} · sent {u.lease!.sentAt ? formatDate(u.lease!.sentAt.toISOString().slice(0, 10)) : ""}</span>
                </Link>
                <Badge tone="blue">Waiting for signature</Badge>
                <span className="basis-full sm:hidden" aria-hidden="true" />
                <ButtonLink href={`/phone?as=${u.tenant!.id}`} size="sm" variant="dark">Open their phone</ButtonLink>
                <ResendAgreementButton leaseId={u.lease!.id} />
                <CancelAgreementButton leaseId={u.lease!.id} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card aria-labelledby="end-h">
        <CardHeader id="end-h" title="Ending in the next 90 days" sub="Send renewal offers; tenants renew, give notice or ask to talk from their phone" />
        {ending.length === 0 ? (
          <Empty title="No leases end in the next 90 days" />
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {ending.map((u) => {
              const days = diffDays(u.lease!.endDate, p.today);
              const state = u.renewal
                ? { badge: <Badge tone="green">Renewed · {money(u.renewal.monthlyRentCents)}</Badge>, cta: null }
                : u.status === "notice"
                  ? { badge: <Badge tone="amber">Moving out {formatDate(u.lease!.moveOutDate ?? u.lease!.endDate)}</Badge>, cta: null }
                  : u.offer?.status === "sent"
                    ? { badge: <Badge tone="blue">Offer sent · {money(u.offer.newRentCents)}</Badge>, cta: null }
                    : u.offer?.status === "discuss"
                      ? { badge: <Badge tone="amber">Wants to talk</Badge>, cta: "Revise offer" }
                      : { badge: <Badge tone="gray" dot={false}>No offer yet</Badge>, cta: "Send offer" };
              return (
                <li key={u.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-sand-200 p-3.5">
                  <Avatar name={u.tenant!.name} color={u.tenant!.avatarColor} size={34} />
                  <Link href={`/dashboard/units/${u.id}#renewal`} className="min-w-[180px] flex-1 hover:underline">
                    <span className="block truncate font-bold">{u.tenant!.company ?? u.tenant!.name}</span>
                    <span className="block truncate text-[13px] text-espresso-500">{u.place} · ends {formatDate(u.lease!.endDate)} · {days} days</span>
                    <span className="mt-1 block">{state.badge}</span>
                  </Link>
                  {state.cta && <ButtonLink href={`/dashboard/units/${u.id}#renewal`} size="sm" variant="primary">{state.cta}</ButtonLink>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="p-0 sm:p-0" aria-labelledby="all-h">
        <div className="px-4 pt-4 sm:px-[22px] sm:pt-[22px]"><CardHeader id="all-h" title="Active agreements" sub={`${active.length} signed and running`} /></div>
        <div className="m-cards-wrap overflow-x-auto px-4 sm:px-0">
          <table className="m-cards m-flat w-full text-sm">
            <thead><tr className="text-left text-xs tracking-wide text-espresso-500 uppercase"><th className="px-5 py-3 font-semibold">Tenant</th><th className="px-3 py-3 font-semibold">Unit</th><th className="px-3 py-3 text-right font-semibold">Rent</th><th className="px-3 py-3 font-semibold">Term</th><th className="px-5 py-3 font-semibold">Signed</th></tr></thead>
            <tbody>
              {activePage.rows.map((u) => (
                <tr key={u.id} className="border-t border-sand-200">
                  <td className="px-5 py-2.5"><Link href={`/dashboard/units/${u.id}`} className="font-semibold hover:underline">{u.tenant!.company ?? u.tenant!.name}</Link></td>
                  <td data-label="Unit" className="px-3 py-2.5">{u.place}</td>
                  <td data-label="Rent" className="px-3 py-2.5 text-right tabular-nums">{money(u.lease!.monthlyRentCents)}</td>
                  <td data-label="Term" className="px-3 py-2.5 whitespace-nowrap">{formatDate(u.lease!.startDate)} – {formatDate(u.lease!.endDate)}</td>
                  <td data-label="Signed" className="px-5 py-2.5 whitespace-nowrap text-espresso-600">{u.lease!.signedAt ? formatDate(u.lease!.signedAt.toISOString().slice(0, 10)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 sm:px-[22px]"><Pagination basePath="/dashboard/agreements" sp={sp} {...activePage} label="agreements" /></div>
      </Card>
    </>
  );
}
