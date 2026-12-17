import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Avatar, Badge, ButtonLink, Card, PageHeader, RentBadge, UnitStatusBadge } from "@/components/ui";
import { money, plural, relativeDue } from "@/lib/format";
import { loadPortfolio } from "@/lib/server/portfolio";
import { PropertySettings } from "@/components/dashboard/property-settings";

/** Full details. Rendered as a page on direct visits and inside a popup when opened from another screen. */
export async function PropertyDetail({ id, modal = false }: { id: string; modal?: boolean }) {
  const p = await loadPortfolio();
  const prop = p.propById.get(id);
  if (!prop) notFound();
  const us = p.unitViews.filter((u) => u.propertyId === id).sort((a, b) => (a.floor ?? 0) - (b.floor ?? 0) || a.label.localeCompare(b.label));
  const floors = [...new Set(us.map((u) => u.floor ?? 0))];
  const rented = us.filter((u) => u.status === "rented" || u.status === "notice").length;
  const roll = us.reduce((s, u) => s + (u.lease && u.lease.status !== "sent" ? u.lease.monthlyRentCents : 0), 0);
  const owed = us.reduce((s, u) => s + u.openBalance, 0);
  const fee = prop.lateFeeType === "none" ? "No late fee" : prop.lateFeeType === "flat" ? money(prop.lateFeeValue) : `${prop.lateFeeValue / 100}% of rent`;
  const floorName = (f: number) => (f === 0 ? "Ground floor" : `Floor ${f}`);

  return (
    <>
      {!modal && (<Link href="/dashboard/properties" className="flex w-max items-center gap-1.5 text-sm font-semibold text-terracotta-700 hover:underline"><ArrowLeft size={16} aria-hidden="true" /> All properties</Link>)}
      <PageHeader
        eyebrow={prop.kind}
        title={prop.name}
        sub={`${prop.address}, ${prop.city}, ${prop.state}`}
        actions={us.some((u) => u.status === "vacant") ? <ButtonLink href={`/dashboard/agreements/new?unit=${us.find((u) => u.status === "vacant")!.id}`} variant="primary">New agreement</ButtonLink> : undefined}
      />
      <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><p className="text-[13px] text-espresso-500">Units rented</p><p className="font-display text-[28px] font-extrabold">{rented} <span className="font-sans text-base font-semibold text-espresso-500">of {us.length}</span></p></Card>
        <Card><p className="text-[13px] text-espresso-500">Monthly rent roll</p><p className="font-display text-[28px] font-extrabold">{money(roll)}</p></Card>
        <Card><p className="text-[13px] text-espresso-500">Owed now</p><p className="font-display text-[28px] font-extrabold">{money(owed)}</p></Card>
        <Card><p className="text-[13px] text-espresso-500">Late fee</p><p className="font-display text-[22px] font-extrabold">{fee}</p><p className="text-xs text-espresso-500">{prop.lateFeeType === "none" ? "reminders only" : `after ${plural(prop.graceDays, "day")} grace`}</p></Card>
      </div>

      <PropertySettings
        prop={{
          id: prop.id, kind: prop.kind, name: prop.name, address: prop.address, city: prop.city, state: prop.state,
          lateFeeType: prop.lateFeeType, lateFeeValue: prop.lateFeeValue, graceDays: prop.graceDays, depositReturnDays: prop.depositReturnDays,
          unit: prop.kind !== "plaza" && us[0] ? { rentCents: us[0].marketRentCents, sqft: us[0].sizeSqft, bedrooms: us[0].bedrooms, bathrooms: us[0].bathrooms } : null,
        }}
      />

      {floors.map((f) => (
        <Card key={f} aria-label={floorName(f)}>
          {prop.kind === "plaza" && (
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[17px] font-extrabold">{floorName(f)}</h2>
              <span className="text-[13px] text-espresso-500">{plural(us.filter((u) => (u.floor ?? 0) === f).length, "unit")}</span>
            </div>
          )}
          <div className="m-cards-wrap overflow-x-auto">
            <table className="m-cards m-flat w-full text-sm">
              <thead>
                <tr className="text-left text-xs tracking-wide text-espresso-500 uppercase">
                  <th className="px-3 py-2.5 font-semibold">Unit</th>
                  <th className="px-3 py-2.5 font-semibold">Tenant</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Rent</th>
                  <th className="px-3 py-2.5 font-semibold">Unit status</th>
                  <th className="px-3 py-2.5 font-semibold">Rent status</th>
                  <th className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {us.filter((u) => (u.floor ?? 0) === f).map((u) => (
                  <tr key={u.id} className="border-t border-sand-200">
                    <td className="px-3 py-3 whitespace-nowrap">
                      <Link href={`/dashboard/units/${u.id}`} className="font-bold hover:underline">{u.label}</Link>
                      <span className="block text-xs text-espresso-500 capitalize">{u.unitType}{u.sizeSqft ? ` · ${u.sizeSqft.toLocaleString()} sq ft` : ""}</span>
                    </td>
                    <td data-label="Tenant" className="px-3 py-3">
                      {u.tenant ? (
                        <span className="flex items-center gap-2.5">
                          <Avatar name={u.tenant.name} color={u.tenant.avatarColor} size={30} />
                          <span className="min-w-0"><span className="block truncate font-semibold">{u.tenant.company ?? u.tenant.name}</span>{u.tenant.company && <span className="block truncate text-xs text-espresso-500">{u.tenant.name}</span>}</span>
                        </span>
                      ) : (
                        <span className="text-espresso-500">—</span>
                      )}
                    </td>
                    <td data-label="Rent" className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{money(u.lease && u.lease.status !== "sent" ? u.lease.monthlyRentCents : u.marketRentCents)}{!u.lease && <span className="block text-xs text-espresso-500">asking</span>}</td>
                    <td data-label="Unit status" className="px-3 py-3"><UnitStatusBadge status={u.status} /></td>
                    <td data-label="Rent status" className="px-3 py-3 whitespace-nowrap">
                      {u.worstStatus ? (
                        <span className="flex flex-col items-start gap-0.5"><RentBadge status={u.worstStatus} />{u.openRent && u.worstStatus !== "paid" && <span className="text-xs text-espresso-500">{money(Math.max(u.openBalance, u.openRent.balance))} · {relativeDue(u.openRent.dueDate, p.today)}</span>}</span>
                      ) : u.status === "agreement_sent" ? (
                        <Badge tone="blue" dot={false}>Waiting for signature</Badge>
                      ) : (
                        <span className="text-espresso-500">—</span>
                      )}
                    </td>
                    <td className="m-full px-3 py-3 text-right">
                      <ButtonLink href={u.status === "vacant" ? `/dashboard/agreements/new?unit=${u.id}` : `/dashboard/units/${u.id}`} size="sm" variant={u.status === "vacant" ? "primary" : "secondary"}>
                        {u.status === "vacant" ? "New agreement" : "Open"}
                      </ButtonLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </>
  );
}
