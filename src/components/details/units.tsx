import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, MessageCircle, Phone, ScanSearch, Smartphone } from "lucide-react";
import { LeasePhotos, StartMoveOutButton } from "@/components/condition/owner-controls";
import { REPORT_STATUS, leaseRooms, roomsForUnit } from "@/lib/condition";
import { listReports, photoSrc, photosFor } from "@/lib/server/condition";
import { CancelAgreementButton, RemindButton, ResendAgreementButton } from "@/components/dashboard/action-buttons";
import { LogPaymentForm, NewAgreementForm } from "@/components/dashboard/forms";
import { Avatar, Badge, ButtonLink, Card, CardHeader, PageHeader, RentBadge, UnitStatusBadge } from "@/components/ui";
import { addMonths, diffDays, formatDate, money, periodOf, relativeDue } from "@/lib/format";
import { RenewalOfferForm } from "@/components/dashboard/renewal-form";
import { loadPortfolio, paymentsFor, tenantOptions } from "@/lib/server/portfolio";

const METHOD: Record<string, string> = { card: "Card", ach: "ACH", cash: "Cash", check: "Check", deposit: "Deposit" };

/** Full details. Rendered as a page on direct visits and inside a popup when opened from another screen. */
export async function UnitDetail({ id, modal = false }: { id: string; modal?: boolean }) {
  const p = await loadPortfolio();
  const u = p.unitViews.find((x) => x.id === id);
  if (!u) notFound();
  const lease = u.lease;
  const tenant = u.tenant;
  const list = lease ? (p.chargesByLease.get(lease.id) ?? []).slice().sort((a, b) => b.dueDate.localeCompare(a.dueDate) || a.type.localeCompare(b.type)) : [];
  const pays = lease && lease.status !== "sent" ? await paymentsFor(p.db, [lease.id]) : [];
  const open = list.filter((c) => c.balance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const past = p.leaseRows.filter((l) => l.unitId === u.id && l.id !== lease?.id && (l.status === "ended" || l.status === "cancelled"));
  const nextFirst = `${periodOf(addMonths(p.today, 1))}-01`;
  const commercial = u.property.kind !== "house";
  const isSingle = u.property.kind !== "plaza";
  const slots = roomsForUnit(u);
  const [allReports, leasePhotos] = await Promise.all([listReports(p.db), lease ? photosFor(p.db, [lease.id]) : Promise.resolve([])]);
  const history = allReports.filter((r) => r.unit.id === u.id || (tenant && r.tenant.id === tenant.id));
  const moveIn = leasePhotos.filter((ph) => ph.phase === "move_in").map((ph) => ({ room: ph.room, url: photoSrc(ph), source: ph.source }));
  // Default rooms plus any the owner added; while photos are missing every default room stays open.
  const roomSlots = leaseRooms(slots, leasePhotos, "edit");
  const shownSlots = leaseRooms(slots, leasePhotos);
  const openReport = lease ? history.find((r) => r.lease.id === lease.id && r.report.status !== "settled") : undefined;

  return (
    <>
      {!modal && (<Link href={isSingle ? "/dashboard/properties" : `/dashboard/properties/${u.propertyId}`} className="flex w-max items-center gap-1.5 text-sm font-semibold text-terracotta-700 hover:underline">
        <ArrowLeft size={16} aria-hidden="true" /> {isSingle ? "All properties" : u.property.name}
      </Link>)}
      <PageHeader
        eyebrow={`${u.property.kind}${u.property.kind === "plaza" ? ` · ${u.floor === 0 ? "ground floor" : `floor ${u.floor}`}` : ""}`}
        title={u.place}
        sub={`${u.property.address}, ${u.property.city}, ${u.property.state} · ${u.unitType}${u.sizeSqft ? ` · ${u.sizeSqft.toLocaleString()} sq ft` : ""}${u.bedrooms ? ` · ${u.bedrooms} bd / ${u.bathrooms} ba` : ""}`}
        actions={<UnitStatusBadge status={u.status} />}
      />

      {u.status === "vacant" && (
        <Card id="new-agreement" aria-labelledby="na-h" className="scroll-mt-28">
          <CardHeader id="na-h" title="New rental agreement" sub={`Asking rent ${money(u.marketRentCents)}/month. The agreement is generated from this unit and ${u.property.state} rules, then sent to the tenant's phone.`} />
          <NewAgreementForm unitId={u.id} slots={slots} tenants={tenantOptions(p)} rentCents={u.marketRentCents} commercial={commercial} defaultStart={nextFirst} />
        </Card>
      )}

      {lease && tenant && (
        <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
          <Card aria-labelledby="tenant-h">
            <CardHeader id="tenant-h" title={lease.status === "sent" ? "Agreement sent" : "Tenant"} action={lease.status === "sent" ? <Badge tone="blue">Waiting for signature</Badge> : u.worstStatus ? <RentBadge status={u.worstStatus} /> : undefined} />
            <div className="flex items-center gap-3">
              <Avatar name={tenant.name} color={tenant.avatarColor} size={48} />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-extrabold">{tenant.company ?? tenant.name}</p>
                {tenant.company && <p className="text-sm text-espresso-600">{tenant.name}</p>}
              </div>
            </div>
            <ul className="mt-4 flex flex-col gap-2 text-sm">
              <li className="flex items-center gap-2.5"><Phone size={15} className="text-espresso-500" aria-hidden="true" />{tenant.phone}</li>
              <li className="flex items-center gap-2.5"><Mail size={15} className="text-espresso-500" aria-hidden="true" />{tenant.email}</li>
              <li className="flex items-center gap-2.5"><MessageCircle size={15} className="text-espresso-500" aria-hidden="true" />
                <span className="flex gap-1.5">{tenant.smsOptIn ? <Badge tone="blue" dot={false}>SMS</Badge> : <Badge tone="gray" dot={false}>No SMS</Badge>}{tenant.whatsappOptIn ? <Badge tone="green" dot={false}>WhatsApp</Badge> : <Badge tone="gray" dot={false}>No WhatsApp</Badge>}</span>
              </li>
            </ul>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-sand-200 pt-4 text-sm">
              <div><dt className="text-espresso-500">Rent</dt><dd className="font-bold">{money(lease.monthlyRentCents)}/mo · day {lease.dueDay}</dd></div>
              <div><dt className="text-espresso-500">Deposit</dt><dd className="font-bold">{money(lease.depositCents)}</dd></div>
              <div><dt className="text-espresso-500">Starts</dt><dd className="font-bold">{formatDate(lease.startDate)}</dd></div>
              <div><dt className="text-espresso-500">Ends</dt><dd className="font-bold">{formatDate(lease.endDate)}</dd></div>
              <div className="col-span-2"><dt className="text-espresso-500">{lease.status === "sent" ? "Sent" : "Signed"}</dt><dd className="font-bold">{lease.status === "sent" ? (lease.sentAt ? formatDate(lease.sentAt.toISOString().slice(0, 10)) : "—") : `${lease.signatureName ?? tenant.name}${lease.signedAt ? ` · ${formatDate(lease.signedAt.toISOString().slice(0, 10))}` : ""}`}</dd></div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              <ButtonLink href={`/phone?as=${tenant.id}`} variant="dark" size="sm"><Smartphone size={14} aria-hidden="true" /> Open {tenant.name.split(" ")[0]}&apos;s phone</ButtonLink>
              {lease.status === "sent" && (
                <>
                  <ResendAgreementButton leaseId={lease.id} />
                  <CancelAgreementButton leaseId={lease.id} />
                </>
              )}
            </div>
          </Card>

          {lease.status === "sent" ? (
            <Card aria-labelledby="flow-h">
              <CardHeader id="flow-h" title="What happens next" />
              <ol className="flex flex-col gap-3 text-sm">
                {[
                  ["Sent", `The agreement link went to ${tenant.name.split(" ")[0]} by WhatsApp, SMS and email.`, true],
                  ["Tenant e-signs", "They read it on their phone, type their name and sign.", false],
                  ["Approved & rented", "The unit turns Rented, the deposit is charged and rent reminders start.", false],
                ].map(([t, d, done], i) => (
                  <li key={String(t)} className="flex gap-3">
                    <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? "bg-terracotta-500 text-white" : "bg-sand-100 text-espresso-600"}`}>{i + 1}</span>
                    <span><b>{t}</b><span className="block text-espresso-600">{d}</span></span>
                  </li>
                ))}
              </ol>
            </Card>
          ) : (
            <Card aria-labelledby="pay-h">
              <CardHeader id="pay-h" title="Log a payment" sub="Cash or a bank transfer received outside the app. The tenant still gets a receipt." action={u.openRent && u.openRent.balance > 0 ? <RemindButton chargeId={u.openRent.id} label="Send reminder" /> : undefined} />
              <LogPaymentForm charges={open.map((c) => ({ id: c.id, label: `${c.description.split(" · ")[0]} (due ${formatDate(c.dueDate)})`, balance: c.balance }))} />
            </Card>
          )}
        </div>
      )}

      {lease && lease.status !== "sent" && (
        <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <Card aria-labelledby="charges-h">
            <CardHeader id="charges-h" title="Charges" sub="Rent, late fees and deposit for this agreement" />
            <div className="m-cards-wrap overflow-x-auto">
              <table className="m-cards m-flat w-full text-sm">
                <thead><tr className="text-left text-xs tracking-wide text-espresso-500 uppercase"><th className="px-3 py-2 font-semibold">Charge</th><th className="px-3 py-2 font-semibold">Due</th><th className="px-3 py-2 text-right font-semibold">Amount</th><th className="px-3 py-2 text-right font-semibold">Paid</th><th className="px-3 py-2 font-semibold">Status</th></tr></thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id} className="border-t border-sand-200">
                      <td className="px-3 py-2.5 font-semibold">{c.description.split(" · ")[0]}{c.invoiceNo && <span className="block text-xs font-normal text-espresso-500">{c.invoiceNo}</span>}</td>
                      <td data-label="Due" className="px-3 py-2.5 whitespace-nowrap">{formatDate(c.dueDate)}{c.balance > 0 && <span className="block text-xs text-espresso-500">{relativeDue(c.dueDate, p.today)}</span>}</td>
                      <td data-label="Amount" className="px-3 py-2.5 text-right tabular-nums">{money(c.amountCents)}</td>
                      <td data-label="Paid" className="px-3 py-2.5 text-right tabular-nums">{money(c.paidCents)}</td>
                      <td data-label="Status" className="px-3 py-2.5"><RentBadge status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card aria-labelledby="pays-h">
            <CardHeader id="pays-h" title="Payments" sub={`${pays.length} received · receipts sent automatically`} />
            <ul className="flex flex-col">
              {pays.length === 0 && <li className="text-sm text-espresso-500">No payments yet.</li>}
              {pays.map((pay) => (
                <li key={pay.id} className="flex items-center justify-between gap-3 border-t border-sand-200 py-2.5 text-sm first:border-0">
                  <span><b>{money(pay.amountCents)}</b> <span className="text-espresso-500">· {METHOD[pay.method]}</span><span className="block text-xs text-espresso-500">{formatDate(pay.paidOn)} · {pay.receiptNo}</span></span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {lease && tenant && (lease.status === "active" || lease.status === "ending") && (diffDays(lease.endDate, p.today) <= 120 || u.offer || u.renewal) && (
        <Card id="renewal" aria-labelledby="ren-h" className="scroll-mt-28">
          <CardHeader
            id="ren-h"
            title="Lease renewal"
            sub={`Current lease ends ${formatDate(lease.endDate)} · ${diffDays(lease.endDate, p.today)} days left`}
            action={
              u.renewal ? <Badge tone="green">Renewed</Badge>
              : lease.status === "ending" ? <Badge tone="amber">Moving out</Badge>
              : u.offer?.status === "sent" ? <Badge tone="blue">Offer sent</Badge>
              : u.offer?.status === "discuss" ? <Badge tone="amber">Wants to talk</Badge>
              : <Badge tone="gray" dot={false}>No offer yet</Badge>
            }
          />
          {u.renewal ? (
            <p className="text-sm">
              {tenant.name.split(" ")[0]} signed a renewal on {u.renewal.signedAt ? formatDate(u.renewal.signedAt.toISOString().slice(0, 10)) : ""}:{" "}
              <b>{money(u.renewal.monthlyRentCents)}/mo</b> from {formatDate(u.renewal.startDate)} to {formatDate(u.renewal.endDate)}
              {u.renewal.monthlyRentCents !== lease.monthlyRentCents && <> (was {money(lease.monthlyRentCents)})</>}. Rent reminders switch to the new amount automatically.
            </p>
          ) : lease.status === "ending" ? (
            <p className="text-sm">
              {tenant.name.split(" ")[0]} gave notice and moves out on <b>{formatDate(lease.moveOutDate ?? lease.endDate)}</b>
              {u.offer?.status === "declined" && u.offer.tenantComment ? <> (&ldquo;{u.offer.tenantComment}&rdquo;)</> : null}. The unit turns vacant the day after; list it early to avoid an empty month.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {u.offer?.status === "sent" && (
                <p className="rounded-xl bg-st-blue-soft px-3.5 py-2.5 text-sm text-st-blue">
                  Offer sent {formatDate(u.offer.sentOn)}: <b>{money(u.offer.newRentCents)}/mo</b> for {u.offer.months} months. Waiting for {tenant.name.split(" ")[0]} to answer on their phone.
                </p>
              )}
              {u.offer?.status === "discuss" && (
                <p className="rounded-xl bg-st-amber-soft px-3.5 py-2.5 text-sm text-st-amber">
                  {tenant.name.split(" ")[0]} wants to talk about the {money(u.offer.newRentCents)}/mo offer: <b>&ldquo;{u.offer.tenantComment}&rdquo;</b>. Call {tenant.phone} or send a revised offer below.
                </p>
              )}
              <RenewalOfferForm leaseId={lease.id} currentRentCents={lease.monthlyRentCents} endDate={lease.endDate} revised={Boolean(u.offer)} />
            </div>
          )}
        </Card>
      )}

      {(lease || history.length > 0) && (
        <Card id="condition" aria-labelledby="cond-h" className="scroll-mt-28">
          <CardHeader
            id="cond-h"
            title="Condition photos and move-out comparisons"
            sub={lease ? `Move-in photos for ${tenant?.name.split(" ")[0] ?? "this tenant"}${moveIn.length ? ` · ${moveIn.length} of ${roomSlots.length} rooms` : ""}. Every comparison for this unit and tenant is kept below.` : "Comparisons from earlier tenants of this unit."}
            action={
              lease && (lease.status === "active" || lease.status === "ending") ? (
                openReport ? <ButtonLink href={`/dashboard/comparisons/${openReport.report.id}`} size="sm" variant="primary"><ScanSearch size={14} aria-hidden="true" /> Open move-out check</ButtonLink> : <StartMoveOutButton leaseId={lease.id} />
              ) : undefined
            }
          />
          {lease && (
            moveIn.length >= roomSlots.length || lease.status === "sent" ? (
              moveIn.length ? (
                <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {shownSlots.map((sl) => {
                    const ph = moveIn.find((m) => m.room === sl.room);
                    return (
                      <li key={sl.room}>
                        {ph ? <a href={ph.url} target="_blank" rel="noreferrer"><img src={ph.url} alt={`${sl.label} at move-in`} className="aspect-[4/3] w-full rounded-xl object-cover" /></a> : <div className="grid aspect-[4/3] place-items-center rounded-xl bg-sand-100 text-xs text-espresso-500">No photo</div>}
                        <p className="mt-1 text-xs font-semibold text-espresso-600">{sl.label}</p>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-sm text-espresso-500">No move-in photos were added to this agreement.</p>
            ) : (
              <LeasePhotos leaseId={lease.id} phase="move_in" slots={roomSlots} photos={moveIn} />
            )
          )}
          <div className={lease ? "mt-5 border-t border-sand-200 pt-4" : ""}>
            <p className="mb-2 text-xs font-bold tracking-wide text-espresso-500 uppercase">Comparison history</p>
            {history.length === 0 ? (
              <p className="text-sm text-espresso-500">No move-out comparisons yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {history.map((h) => {
                  const st = REPORT_STATUS[h.report.status]!;
                  return (
                    <li key={h.report.id}>
                      <Link href={`/dashboard/comparisons/${h.report.id}`} className="flex items-center gap-3 rounded-xl border border-sand-200 p-2.5 hover:bg-sand-50">
                        {h.thumb ? <img src={h.thumb} alt="" className="h-12 w-16 rounded-lg object-cover" /> : <span className="h-12 w-16 rounded-lg bg-sand-100" />}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">#{h.report.number} · {h.tenant.company ?? h.tenant.name}</span>
                          <span className="block truncate text-xs text-espresso-500">{h.unit.id === u.id ? "" : `${h.place} · `}{formatDate(h.report.startedOn)} · {h.damageCount} damage · {money(h.report.totalCents)}</span>
                        </span>
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      )}

      {past.length > 0 && (
        <Card aria-labelledby="past-h">
          <CardHeader id="past-h" title="Earlier agreements" />
          <ul className="text-sm">{past.map((l) => <li key={l.id} className="border-t border-sand-200 py-2 first:border-0">{formatDate(l.startDate)} – {formatDate(l.endDate)} · {money(l.monthlyRentCents)}/mo · <span className="capitalize">{l.status}</span></li>)}</ul>
        </Card>
      )}
    </>
  );
}
