"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Check, Send } from "lucide-react";
import { sendRenewalOfferAction } from "@/app/dashboard/actions";
import { Select } from "@/components/select";
import { Field, buttonClass, inputClass } from "@/components/ui";
import { addDays, addMonths, formatDate, money } from "@/lib/format";

export function RenewalOfferForm({ leaseId, currentRentCents, endDate, revised }: { leaseId: string; currentRentCents: number; endDate: string; revised?: boolean }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(sendRenewalOfferAction, null);
  const suggested = Math.round((currentRentCents * 1.03) / 2500) * 25; // +3%, rounded to $25
  const [rent, setRent] = useState(String(suggested));
  const [months, setMonths] = useState("12");
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  const cents = Math.round(parseFloat(rent || "0") * 100);
  const change = cents - currentRentCents;
  const pct = currentRentCents ? (change / currentRentCents) * 100 : 0;
  const start = addDays(endDate, 1);
  const end = addDays(addMonths(start, Number(months)), -1);

  if (state?.ok) {
    return <p role="status" className="flex items-center gap-2 rounded-xl bg-st-green-soft px-3.5 py-2.5 text-sm font-semibold text-st-green"><Check size={16} aria-hidden="true" />{state.message}</p>;
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="leaseId" value={leaseId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="New monthly rent ($)" htmlFor="rent" help={`Now ${money(currentRentCents)} · suggested +3%`}>
          <input id="rent" name="rent" inputMode="decimal" value={rent} onChange={(e) => setRent(e.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
        </Field>
        <Field label="Term" htmlFor="months">
          <Select id="months" name="months" value={months} onChange={setMonths} options={[6, 12, 24, 36].map((m) => ({ value: String(m), label: `${m} months` }))} />
        </Field>
      </div>
      <p className="rounded-xl bg-sand-100 px-3.5 py-2.5 text-sm text-espresso-600">
        {formatDate(start)} – {formatDate(end)} ·{" "}
        <b className={change > 0 ? "text-terracotta-700" : "text-espresso-900"}>
          {change === 0 ? "same rent" : `${change > 0 ? "+" : "−"}${money(Math.abs(change))}/mo (${pct > 0 ? "+" : ""}${pct.toFixed(1)}%)`}
        </b>
        . New rent flows into reminders automatically once signed.
      </p>
      {state && !state.ok && <p role="alert" className="rounded-xl bg-st-red-soft px-3.5 py-2.5 text-sm font-semibold text-st-red">{state.error}</p>}
      <button type="submit" disabled={pending || !(cents > 0)} className={buttonClass("primary", "md", "self-start")}>
        <Send size={16} aria-hidden="true" /> {pending ? "Sending…" : revised ? "Send revised offer" : "Send renewal offer"}
      </button>
    </form>
  );
}
