"use client";

import { useState } from "react";
import { ArrowLeft, ChevronRight, FileText, Lock, Receipt } from "lucide-react";
import type { PhoneData } from "@/lib/server/phone-data";
import { cx } from "@/components/ui";
import { formatDate, money, relativeDue } from "@/lib/format";
import { STATUS_LABEL, type RentStatus } from "@/lib/rent-status";

type Charge = NonNullable<PhoneData["renter"]>["charges"][number];
const pill: Record<RentStatus, string> = {
  paid: "bg-st-green-soft text-st-green",
  partial: "bg-st-amber-soft text-st-amber",
  overdue: "bg-st-red-soft text-st-red",
  due: "bg-st-blue-soft text-st-blue",
  upcoming: "bg-sand-100 text-espresso-600",
};
const Pill = ({ s }: { s: RentStatus }) => <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-bold", pill[s])}>{STATUS_LABEL[s]}</span>;

function Top({ title, sub, back }: { title: string; sub?: string; back?: () => void }) {
  return (
    <div className="flex items-center gap-1 bg-white px-2 pt-2 pb-3">
      {back ? <button type="button" onClick={back} aria-label="Back" className="grid size-11 place-items-center rounded-full"><ArrowLeft size={20} /></button> : <span className="w-3" />}
      <div className="min-w-0">
        <h2 className="truncate font-display text-[20px] font-extrabold">{title}</h2>
        {sub && <p className="truncate text-xs text-espresso-500">{sub}</p>}
      </div>
    </div>
  );
}

/** Invoices (one per month's rent) and payment receipts in one place. */
export function BillsScreen({ data, openInvoice, openReceipt }: { data: PhoneData; openInvoice: (id: string) => void; openReceipt: (id: string) => void }) {
  const [tab, setTab] = useState<"invoices" | "receipts">("invoices");
  const invoices = data.renter!.charges.filter((c) => c.invoiceNo).slice().sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const pays = data.renter!.payments;
  return (
    <>
      <Top title="Bills" sub={`${invoices.length} invoices · ${pays.length} receipts`} />
      <div className="px-4 pb-6">
        <div role="tablist" className="mb-3 grid grid-cols-2 rounded-xl border border-sand-200 bg-white p-1">
          {(["invoices", "receipts"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx("h-10 rounded-lg text-[13.5px] font-bold capitalize", tab === t ? "bg-espresso-900 text-white" : "text-espresso-600")}>
              {t}
            </button>
          ))}
        </div>
        <ul className="rounded-2xl border border-sand-200 bg-white px-4">
          {tab === "invoices" &&
            (invoices.length === 0 ? (
              <li className="py-6 text-center text-sm text-espresso-500">No invoices yet. Each month&apos;s invoice arrives 10 days before rent is due.</li>
            ) : (
              invoices.map((c) => (
                <li key={c.id} className="border-b border-sand-200 last:border-0">
                  <button type="button" onClick={() => openInvoice(c.id)} className="flex w-full items-center gap-3 py-3 text-left">
                    <FileText size={18} className="shrink-0 text-espresso-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{c.description.split(" · ")[0]}</span>
                      <span className="text-xs text-espresso-500">{c.invoiceNo} · due {formatDate(c.dueDate)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1"><b className="text-[14px]">{money(c.amountCents)}</b><Pill s={c.status} /></span>
                  </button>
                </li>
              ))
            ))}
          {tab === "receipts" &&
            (pays.length === 0 ? (
              <li className="py-6 text-center text-sm text-espresso-500">No payments yet.</li>
            ) : (
              pays.map((p) => (
                <li key={p.id} className="border-b border-sand-200 last:border-0">
                  <button type="button" onClick={() => openReceipt(p.id)} className="flex w-full items-center gap-3 py-3 text-left">
                    <Receipt size={18} className="shrink-0 text-espresso-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{p.description.split(" · ")[0]}</span>
                      <span className="text-xs text-espresso-500">{formatDate(p.paidOn)} · {p.receiptNo}</span>
                    </span>
                    <span className="flex items-center gap-1"><b className="text-[14px]">{money(p.amountCents)}</b><ChevronRight size={16} className="text-espresso-500" /></span>
                  </button>
                </li>
              ))
            ))}
        </ul>
      </div>
    </>
  );
}

export function InvoiceScreen({ data, id, back, pay }: { data: PhoneData; id: string; back: () => void; pay: (chargeId: string) => void }) {
  const r = data.renter!;
  const inv = r.charges.find((c) => c.id === id);
  if (!inv) return <><Top title="Invoice" back={back} /><p className="p-6 text-sm text-espresso-500">Invoice not found.</p></>;
  // Line items: this month's rent, late fees for the same month, and anything still owed from before.
  const fees = r.charges.filter((c: Charge) => c.leaseId === inv.leaseId && c.type === "late_fee" && c.period === inv.period);
  const earlier = r.charges.filter((c: Charge) => c.leaseId === inv.leaseId && c.id !== inv.id && c.type !== "late_fee" && c.dueDate < inv.dueDate && c.balance > 0);
  const owed = inv.balance + fees.reduce((s, f) => s + f.balance, 0) + earlier.reduce((s, c) => s + c.balance, 0);
  const paid = inv.paidCents + fees.reduce((s, f) => s + f.paidCents, 0);
  const lease = r.leases.find((l) => l.id === inv.leaseId);
  const nextToPay = [inv, ...fees, ...earlier].find((c) => c.balance > 0);
  return (
    <>
      <Top title={inv.invoiceNo ?? "Invoice"} sub={inv.place} back={back} />
      <div className="flex flex-col gap-4 px-4 pb-6">
        <div className="rounded-2xl border border-sand-200 bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-wide text-espresso-500 uppercase">Invoice</p>
              <p className="font-display text-[20px] font-extrabold">{inv.invoiceNo}</p>
            </div>
            <Pill s={inv.status} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
            <div><dt className="text-espresso-500">Issued</dt><dd className="font-semibold">{inv.invoiceSentOn ? formatDate(inv.invoiceSentOn) : "—"}</dd></div>
            <div><dt className="text-espresso-500">Due</dt><dd className="font-semibold">{formatDate(inv.dueDate)}</dd></div>
            <div className="col-span-2"><dt className="text-espresso-500">Billed to</dt><dd className="font-semibold">{data.user.company ?? data.user.name}{data.user.company ? ` (${data.user.name})` : ""}</dd></div>
            <div className="col-span-2"><dt className="text-espresso-500">From</dt><dd className="font-semibold">{lease?.ownerName ?? "Landlord"}</dd></div>
          </dl>
        </div>
        <div className="rounded-2xl border border-sand-200 bg-white p-4 text-[14px]">
          <div className="flex justify-between py-1.5"><span>{inv.description.split(" · ")[0]}</span><b>{money(inv.amountCents)}</b></div>
          {fees.map((f) => <div key={f.id} className="flex justify-between py-1.5 text-st-red"><span>Late fee</span><b>{money(f.amountCents)}</b></div>)}
          {earlier.map((c) => <div key={c.id} className="flex justify-between py-1.5 text-espresso-600"><span>Previous balance · {c.description.split(" · ")[0]}</span><b>{money(c.balance)}</b></div>)}
          {paid > 0 && <div className="flex justify-between py-1.5 text-st-green"><span>Paid</span><b>−{money(paid)}</b></div>}
          <div className="mt-1 flex justify-between border-t border-sand-200 pt-2.5"><b>Amount due</b><b className="font-display text-lg">{money(owed)}</b></div>
          {owed > 0 && <p className="mt-1 text-xs text-espresso-500">{relativeDue(inv.dueDate, data.demoDate)}</p>}
        </div>
        {nextToPay ? (
          <button type="button" onClick={() => pay(nextToPay.id)} className="flex h-[52px] items-center justify-center gap-2 rounded-xl bg-terracotta-500 text-[16px] font-bold text-white">
            <Lock size={16} aria-hidden="true" /> Pay {money(nextToPay.balance)}
          </button>
        ) : (
          <p className="rounded-xl bg-st-green-soft px-4 py-3 text-center text-sm font-semibold text-st-green">Paid in full. Thank you!</p>
        )}
      </div>
    </>
  );
}
