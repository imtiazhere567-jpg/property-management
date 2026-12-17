import Link from "next/link";
import { MobileChoice } from "@/components/mobile-choice";
import { Building2, FileSignature, Home, Plus, Store } from "lucide-react";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Badge, ButtonLink, Card, Empty, PageHeader, UnitStatusBadge, cx } from "@/components/ui";
import { money, plural } from "@/lib/format";
import { loadPortfolio } from "@/lib/server/portfolio";

export const metadata = { title: "Properties" };

const KINDS = [
  { id: "all", label: "All" },
  { id: "house", label: "Houses" },
  { id: "plaza", label: "Plazas" },
  { id: "shop", label: "Shops" },
];
const ICON = { house: Home, plaza: Building2, shop: Store } as const;

export default async function PropertiesPage({ searchParams }: PageProps<"/dashboard/properties">) {
  const sp = await searchParams;
  const kind = typeof sp.kind === "string" ? sp.kind : "all";
  const onlyVacant = sp.status === "vacant";
  const q = param(sp, "q");
  const state = param(sp, "state");
  const p = await loadPortfolio();
  const props = p.props.filter((x) => (kind === "all" || x.kind === kind) && (!state || x.state === state) && matches(q, x.name, x.address, x.city));
  const vacant = p.unitViews.filter((u) => u.status === "vacant" && (kind === "all" || u.property.kind === kind) && (!state || u.property.state === state) && matches(q, u.place, u.property.city, u.unitType));
  const propPage = paginate(props, sp, 12);
  const vacantPage = paginate(vacant, sp, 12);
  const states = [...new Set(p.props.map((x) => x.state))].sort();

  const chip = (href: string, active: boolean, label: string, count?: number) => (
    <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cx("flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold", active ? "border-espresso-900 bg-espresso-900 text-white" : "border-sand-200 bg-white hover:bg-sand-100")}>
      {label}
      {count !== undefined && <span className={cx("text-xs", active ? "text-sand-300" : "text-espresso-500")}>{count}</span>}
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Properties"
        sub={`${plural(p.props.length, "property", "properties")} · ${plural(p.unitViews.length, "rentable unit")}`}
        actions={<ButtonLink href="/dashboard/properties/new" variant="primary"><Plus size={16} aria-hidden="true" /> Add property</ButtonLink>}
      />
      <MobileChoice
        label="Show"
        current={onlyVacant ? "/dashboard/properties?status=vacant" : `/dashboard/properties${kind === "all" ? "" : `?kind=${kind}`}`}
        choices={[
          ...KINDS.map((k) => ({ href: `/dashboard/properties${k.id === "all" ? "" : `?kind=${k.id}`}`, label: k.id === "all" ? "All properties" : k.label, count: k.id === "all" ? p.props.length : p.props.filter((x) => x.kind === k.id).length, group: "Properties" })),
          { href: "/dashboard/properties?status=vacant", label: "Vacant units", count: p.unitViews.filter((u) => u.status === "vacant").length, group: "Ready to rent" },
        ]}
      />
      <div className="hidden flex-wrap gap-2 sm:flex">
        {KINDS.map((k) => chip(`/dashboard/properties${k.id === "all" ? "" : `?kind=${k.id}`}${onlyVacant ? `${k.id === "all" ? "?" : "&"}status=vacant` : ""}`, kind === k.id, k.label, k.id === "all" ? p.props.length : p.props.filter((x) => x.kind === k.id).length))}
        <span className="mx-1 w-px bg-sand-200" aria-hidden="true" />
        {chip(`/dashboard/properties${kind !== "all" ? `?kind=${kind}&` : "?"}status=vacant`, onlyVacant, "Vacant units", p.unitViews.filter((u) => u.status === "vacant").length)}
      </div>
      <ListToolbar
        placeholder={onlyVacant ? "Search vacant units" : "Search name, address or city"}
        total={onlyVacant ? vacant.length : props.length}
        filters={[{ param: "state", label: "States", options: states.map((s) => ({ value: s, label: s })), width: "w-[150px]" }]}
      />

      {onlyVacant ? (
        <Card aria-labelledby="vac-h">
          <div className="mb-4">
            <h2 id="vac-h" className="font-display text-[17px] font-extrabold">Vacant units</h2>
            <p className="text-[13px] text-espresso-500">Pick a unit to send a new tenant an agreement by WhatsApp and SMS.</p>
          </div>
          {vacantPage.total === 0 ? (
            <Empty title="No vacant units">Every unit is rented or has an agreement out.</Empty>
          ) : (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {vacantPage.rows.map((u) => {
                const Icon = ICON[u.property.kind];
                return (
                  <li key={u.id} className="flex min-w-0 items-center gap-3 rounded-2xl border border-sand-200 p-3.5">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-terracotta-100 text-terracotta-700"><Icon size={20} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{u.place}</p>
                      <p className="text-[12.5px] text-espresso-500">{u.unitType}{u.sizeSqft ? ` · ${u.sizeSqft.toLocaleString()} sq ft` : ""} · {money(u.marketRentCents)}/mo</p>
                    </div>
                    <ButtonLink href={`/dashboard/agreements/new?unit=${u.id}`} size="sm" variant="primary"><FileSignature size={14} aria-hidden="true" /> Agreement</ButtonLink>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4"><Pagination basePath="/dashboard/properties" sp={sp} {...vacantPage} label="vacant units" /></div>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {propPage.rows.map((prop) => {
            const us = p.unitViews.filter((u) => u.propertyId === prop.id);
            const rented = us.filter((u) => u.status === "rented" || u.status === "notice").length;
            const roll = us.reduce((s, u) => s + (u.lease && u.lease.status !== "sent" ? u.lease.monthlyRentCents : 0), 0);
            const owed = us.reduce((s, u) => s + u.openBalance, 0);
            const overdue = us.filter((u) => u.worstStatus === "overdue").length;
            const Icon = ICON[prop.kind];
            const single = us.length === 1 ? us[0] : null;
            return (
              <li key={prop.id} className="min-w-0">
                <Link href={single ? `/dashboard/units/${single.id}` : `/dashboard/properties/${prop.id}`} className="flex h-full flex-col gap-4 rounded-[var(--radius-card)] border border-sand-200 bg-white p-5 shadow-[var(--shadow-card)] transition-colors hover:border-sand-300">
                  <div className="flex items-start gap-3">
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-terracotta-100 text-terracotta-700"><Icon size={22} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[17px] font-extrabold">{prop.name}</p>
                      <p className="truncate text-[13px] text-espresso-500">{prop.kind === "plaza" ? `${prop.address}, ` : ""}{prop.city}, {prop.state}</p>
                    </div>
                    <Badge tone="gray" dot={false} className="capitalize">{prop.kind}</Badge>
                  </div>
                  {single ? (
                    <div className="flex items-center justify-between gap-2">
                      <UnitStatusBadge status={single.status} />
                      <span className="truncate text-sm text-espresso-600">{single.tenant ? (single.tenant.company ?? single.tenant.name) : `${money(single.marketRentCents)}/mo asking`}</span>
                    </div>
                  ) : (
                    <div>
                      <div className="mb-1.5 flex justify-between text-[13px]"><span className="text-espresso-500">{plural(prop.floors ?? 1, "floor")} · {rented} of {us.length} rented</span><b>{Math.round((rented / us.length) * 100)}%</b></div>
                      <div className="flex gap-[3px]" aria-hidden="true">
                        {us.map((u) => (
                          <span key={u.id} className={cx("h-2 flex-1 rounded-sm", u.status === "rented" ? "bg-terracotta-500" : u.status === "notice" ? "bg-st-amber" : u.status === "agreement_sent" ? "bg-st-blue" : "bg-sand-200")} />
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="mt-auto grid grid-cols-2 gap-2 border-t border-sand-200 pt-3 text-[13px]">
                    <div><p className="text-espresso-500">Monthly rent</p><p className="font-display text-base font-extrabold">{money(roll)}</p></div>
                    <div className="text-right"><p className="text-espresso-500">Owed now</p><p className={cx("font-display text-base font-extrabold", owed > 0 && "text-st-red")}>{money(owed)}{overdue > 0 && <span className="ml-1 font-sans text-xs font-semibold">· {overdue} overdue</span>}</p></div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {!onlyVacant && (propPage.total === 0 ? <Empty title="No properties match">Try a different search or clear the filters.</Empty> : <Pagination basePath="/dashboard/properties" sp={sp} {...propPage} label="properties" />)}
    </>
  );
}
