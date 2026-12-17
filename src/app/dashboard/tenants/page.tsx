import Link from "next/link";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Avatar, Badge, ButtonLink, Card, Empty, PageHeader, RentBadge } from "@/components/ui";
import { money } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/rent-status";
import { loadPortfolio } from "@/lib/server/portfolio";

export const metadata = { title: "Tenants" };

export default async function TenantsPage({ searchParams }: PageProps<"/dashboard/tenants">) {
  const sp = await searchParams;
  const q = param(sp, "q");
  const type = param(sp, "type");
  const status = param(sp, "status");
  const property = param(sp, "property");
  const p = await loadPortfolio();
  const all = p.unitViews.filter((u) => u.tenant && u.lease).sort((a, b) => (a.tenant!.company ?? a.tenant!.name).localeCompare(b.tenant!.company ?? b.tenant!.name));
  const homes = all.filter((u) => u.property.kind === "house").length;
  const statusOf = (u: (typeof all)[number]) => (u.lease!.status === "sent" ? "signing" : (u.worstStatus ?? "upcoming"));
  const filtered = all.filter(
    (u) =>
      matches(q, u.tenant!.name, u.tenant!.company, u.tenant!.email, u.tenant!.phone, u.place) &&
      (!type || (type === "business" ? u.property.kind !== "house" : u.property.kind === "house")) &&
      (!status || statusOf(u) === status) &&
      (!property || u.propertyId === property),
  );
  const page = paginate(filtered, sp, 15);

  return (
    <>
      <PageHeader title="Tenants" sub={`${all.length} tenants · ${homes} households and ${all.length - homes} businesses`} />
      <ListToolbar
        placeholder="Search name, business, phone, email or unit"
        total={filtered.length}
        filters={[
          { param: "type", label: "Types", options: [{ value: "household", label: "Households" }, { value: "business", label: "Businesses" }], width: "w-[170px]" },
          { param: "status", label: "Rent statuses", options: [...(["overdue", "partial", "due", "upcoming", "paid"] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] })), { value: "signing", label: "Signing agreement" }] },
          { param: "property", label: "Properties", options: p.props.map((x) => ({ value: x.id, label: x.name, description: x.kind })), width: "w-[230px]" },
        ]}
      />
      <Card className="m-cards-card p-0 sm:p-0">
        {page.total === 0 ? (
          <div className="p-6"><Empty title="No tenants match">Try a different search or clear the filters.</Empty></div>
        ) : (
          <div className="m-cards-wrap overflow-x-auto">
            <table className="m-cards w-full text-sm">
              <thead>
                <tr className="text-left text-xs tracking-wide text-espresso-500 uppercase">
                  <th className="px-5 py-3 font-semibold">Tenant</th>
                  <th className="px-3 py-3 font-semibold">Unit</th>
                  <th className="px-3 py-3 font-semibold">Contact</th>
                  <th className="px-3 py-3 font-semibold">Channels</th>
                  <th className="px-3 py-3 text-right font-semibold">Owed now</th>
                  <th className="px-3 py-3 font-semibold">Rent</th>
                  <th className="px-5 py-3"><span className="sr-only">Phone</span></th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((u) => (
                  <tr key={u.id} className="border-t border-sand-200 hover:bg-sand-50">
                    <td className="px-5 py-2.5">
                      <Link href={`/dashboard/units/${u.id}`} className="flex items-center gap-2.5 hover:underline">
                        <Avatar name={u.tenant!.name} color={u.tenant!.avatarColor} size={32} />
                        <span className="min-w-0"><span className="block truncate font-semibold">{u.tenant!.company ?? u.tenant!.name}</span>{u.tenant!.company && <span className="block truncate text-xs text-espresso-500">{u.tenant!.name}</span>}</span>
                      </Link>
                    </td>
                    <td data-label="Unit" className="px-3 py-2.5"><Link href={`/dashboard/units/${u.id}`} className="hover:underline">{u.place}</Link></td>
                    <td data-label="Contact" className="px-3 py-2.5 whitespace-nowrap text-espresso-600">{u.tenant!.phone}<span className="block text-xs">{u.tenant!.email}</span></td>
                    <td data-label="Channels" className="px-3 py-2.5"><span className="flex flex-wrap gap-1">{u.tenant!.smsOptIn && <Badge tone="blue" dot={false}>SMS</Badge>}{u.tenant!.whatsappOptIn && <Badge tone="green" dot={false}>WhatsApp</Badge>}<Badge tone="amber" dot={false}>Email</Badge></span></td>
                    <td data-label="Owed now" className="px-3 py-2.5 text-right font-bold tabular-nums">{money(u.openBalance)}</td>
                    <td data-label="Rent" className="px-3 py-2.5">{u.lease!.status === "sent" ? <Badge tone="blue">Signing</Badge> : u.worstStatus ? <RentBadge status={u.worstStatus} /> : "—"}</td>
                    <td className="m-full px-5 py-2.5 text-right"><ButtonLink href={`/phone?as=${u.tenant!.id}`} size="sm">Phone</ButtonLink></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Pagination basePath="/dashboard/tenants" sp={sp} {...page} label="tenants" />
    </>
  );
}
