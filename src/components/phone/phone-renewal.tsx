"use client";

import { useState, useTransition } from "react";
import { ArrowLeft, CalendarX2, Check, MessageCircle, RefreshCw } from "lucide-react";
import type { PhoneData } from "@/lib/server/phone-data";
import { acceptRenewalAction, declineRenewalAction, discussRenewalAction, giveNoticeAction } from "@/app/phone/actions";
import { DatePicker } from "@/components/date-picker";
import { cx } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { SignaturePad } from "./phone-apps";

function Top({ title, sub, back }: { title: string; sub?: string; back: () => void }) {
  return (
    <div className="flex items-center gap-1 bg-white px-2 pt-2 pb-3">
      <button type="button" onClick={back} aria-label="Back" className="grid size-11 place-items-center rounded-full"><ArrowLeft size={20} /></button>
      <div className="min-w-0">
        <h2 className="truncate font-display text-[20px] font-extrabold">{title}</h2>
        {sub && <p className="truncate text-xs text-espresso-500">{sub}</p>}
      </div>
    </div>
  );
}

function Done({ title, text, back }: { title: string; text: string; back: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 pt-14 pb-6 text-center">
      <span className="grid size-20 place-items-center rounded-full bg-st-green-soft text-st-green"><Check size={40} aria-hidden="true" /></span>
      <h2 className="mt-5 font-display text-[26px] font-extrabold">{title}</h2>
      <p className="mt-2 text-sm text-espresso-600">{text}</p>
      <button type="button" onClick={back} className="mt-8 h-12 w-full rounded-xl border border-sand-200 bg-white font-bold">Done</button>
    </div>
  );
}

/** Move-out notice form, used both when declining a renewal and from the lease screen. */
function NoticeForm({ maxDate, minDate, onSubmit, pending, cta }: { maxDate: string; minDate: string; onSubmit: (date: string, reason: string) => void; pending: boolean; cta: string }) {
  const [date, setDate] = useState(maxDate);
  const [reason, setReason] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Move-out date
        <DatePicker label="Move-out date" min={minDate} max={maxDate} value={date} onChange={setDate} dark quick={[{ label: "Lease end", date: maxDate }, { label: "Earliest", date: minDate }]} />
        <span className="font-normal text-espresso-500">Your lease ends {formatDate(maxDate)}.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Reason <span className="font-normal text-espresso-500">Optional</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Moving for work" className="h-12 rounded-xl border border-sand-300 bg-white px-3.5 text-[15px] font-normal" />
      </label>
      <button type="button" disabled={pending || !date} onClick={() => onSubmit(date, reason)} className="h-[52px] rounded-xl bg-espresso-900 text-[16px] font-bold text-white disabled:opacity-50">
        {pending ? "Sending…" : cta}
      </button>
    </div>
  );
}

export function RenewalScreen({ data, offerId, back, afterAction }: { data: PhoneData; offerId?: string; back: () => void; afterAction: () => Promise<void> }) {
  const offers = data.renter?.offers ?? [];
  const offer = offers.find((o) => o.id === offerId) ?? offers.find((o) => o.status === "sent" || o.status === "discuss");
  const [choice, setChoice] = useState<"renew" | "move" | "talk" | null>(null);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [sig, setSig] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { title: string; text: string }>(null);

  if (done) return <Done title={done.title} text={done.text} back={back} />;
  if (!offer) return <><Top title="Renewal" back={back} /><p className="p-6 text-sm text-espresso-500">There&apos;s no renewal offer for you right now.</p></>;
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: { title: string; text: string }) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong.");
      else {
        setDone(ok);
        await afterAction();
      }
    });

  const answered = offer.status !== "sent" && offer.status !== "discuss";
  const change = offer.newRentCents - offer.currentRentCents;
  return (
    <>
      <Top title="Renewal offer" sub={offer.place} back={back} />
      <div className="flex flex-col gap-4 px-4 pb-6">
        <div className="rounded-[20px] bg-espresso-800 p-5 text-white">
          <p className="text-xs text-sand-300">Your lease ends {formatDate(offer.currentEndDate)}</p>
          <p className="mt-1 font-display text-[24px] leading-tight font-extrabold">Stay {offer.months} more months?</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-white/10 p-3"><p className="text-xs text-sand-300">Now</p><p className="font-display text-lg font-extrabold">{money(offer.currentRentCents)}</p></div>
            <div className="rounded-xl bg-white/10 p-3"><p className="text-xs text-sand-300">New rent</p><p className="font-display text-lg font-extrabold text-terracotta-300">{money(offer.newRentCents)}</p></div>
          </div>
          <p className="mt-3 text-xs text-sand-300">{formatDate(offer.newStartDate)} – {formatDate(offer.newEndDate)} · {change === 0 ? "same rent" : `${change > 0 ? "+" : "−"}${money(Math.abs(change))}/month`} · deposit carries over</p>
        </div>

        {answered ? (
          <p className="rounded-xl bg-sand-100 px-3.5 py-3 text-sm text-espresso-600">You already answered this offer ({offer.status}).</p>
        ) : (
          <>
            {offer.status === "discuss" && (
              <p className="rounded-xl bg-st-amber-soft px-3.5 py-2.5 text-[13px] text-st-amber">You asked to talk: &ldquo;{offer.tenantComment}&rdquo;. Your landlord may send a revised offer.</p>
            )}
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Your answer">
              {([
                ["renew", "Renew", RefreshCw],
                ["move", "Move out", CalendarX2],
                ["talk", "Let's talk", MessageCircle],
              ] as const).map(([id, label, Icon]) => (
                <button key={id} type="button" aria-pressed={choice === id} onClick={() => setChoice(id)} className={cx("flex h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border bg-white text-[13px] font-bold", choice === id ? "border-terracotta-500 text-terracotta-700" : "border-sand-200")}>
                  <Icon size={20} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            {choice === "renew" && (
              <div className="flex flex-col gap-3 rounded-2xl border border-sand-200 bg-white p-4">
                <p className="text-[13px] text-espresso-600">Signing renews your lease on the same terms, with the new rent from {formatDate(offer.newStartDate)}.</p>
                <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                  Type your full legal name
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder={data.user.name} className="h-12 rounded-xl border border-sand-300 px-3.5 text-[15px] font-normal" />
                </label>
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold">Signature <span className="font-normal text-espresso-500">(optional)</span></p>
                  <SignaturePad onChange={setSig} />
                </div>
                <label className="flex items-start gap-2.5 text-[13px] text-espresso-600">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 accent-terracotta-500" />
                  I agree to renew and sign electronically.
                </label>
                <button
                  type="button"
                  disabled={pending || name.trim().length < 3 || !agree}
                  onClick={() => run(() => acceptRenewalAction(data.user.id, offer.id, name, sig), { title: "Lease renewed", text: `You're staying until ${formatDate(offer.newEndDate)}. Your signed renewal is in your email, and reminders will use the new rent of ${money(offer.newRentCents)}.` })}
                  className="h-[52px] rounded-xl bg-terracotta-500 text-[16px] font-bold text-white disabled:opacity-50"
                >
                  {pending ? "Signing…" : "Sign renewal"}
                </button>
              </div>
            )}

            {choice === "move" && (
              <div className="rounded-2xl border border-sand-200 bg-white p-4">
                <NoticeForm
                  minDate={data.demoDate}
                  maxDate={offer.currentEndDate}
                  pending={pending}
                  cta="Send move-out notice"
                  onSubmit={(date, reason) => run(() => declineRenewalAction(data.user.id, offer.id, date, reason), { title: "Notice sent", text: `We've recorded your move-out on ${formatDate(date)}. Your deposit is settled after you leave, within the state deadline.` })}
                />
              </div>
            )}

            {choice === "talk" && (
              <div className="flex flex-col gap-3 rounded-2xl border border-sand-200 bg-white p-4">
                <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                  What would you like to discuss?
                  <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder="e.g. Could we keep the current rent for a 24-month lease?" className="rounded-xl border border-sand-300 px-3.5 py-2.5 text-[15px] font-normal" />
                </label>
                <button
                  type="button"
                  disabled={pending || comment.trim().length < 3}
                  onClick={() => run(() => discussRenewalAction(data.user.id, offer.id, comment), { title: "Message sent", text: "Your landlord will get back to you, possibly with a revised offer." })}
                  className="h-[52px] rounded-xl bg-terracotta-500 text-[16px] font-bold text-white disabled:opacity-50"
                >
                  {pending ? "Sending…" : "Send to landlord"}
                </button>
              </div>
            )}
          </>
        )}
        {error && <p role="alert" className="rounded-xl bg-st-red-soft px-3 py-2 text-sm text-st-red">{error}</p>}
      </div>
    </>
  );
}

export function NoticeScreen({ data, leaseId, back, afterAction }: { data: PhoneData; leaseId?: string; back: () => void; afterAction: () => Promise<void> }) {
  const lease = data.renter?.leases.find((l) => l.id === leaseId) ?? data.renter?.leases.find((l) => l.status === "active");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  if (done) return <Done title="Notice sent" text={`We've recorded your move-out on ${formatDate(done)}. Your deposit is settled after you leave, within the state deadline.`} back={back} />;
  if (!lease || lease.status !== "active") return <><Top title="Moving out" back={back} /><p className="p-6 text-sm text-espresso-500">{lease?.status === "ending" ? `You're moving out on ${formatDate(lease.moveOutDate ?? lease.endDate)}.` : "There's no active lease to give notice on."}</p></>;
  return (
    <>
      <Top title="Moving out" sub={lease.place} back={back} />
      <div className="flex flex-col gap-4 px-4 pb-6">
        <p className="text-[13.5px] text-espresso-600">Let your landlord know when you&apos;re leaving. Your deposit comes back within the state deadline.</p>
        <div className="rounded-2xl border border-sand-200 bg-white p-4">
          <NoticeForm
            minDate={data.demoDate}
            maxDate={lease.endDate}
            pending={pending}
            cta="Send move-out notice"
            onSubmit={(date, reason) =>
              start(async () => {
                setError(null);
                const r = await giveNoticeAction(data.user.id, lease.id, date, reason);
                if (!r.ok) setError(r.error);
                else {
                  setDone(date);
                  await afterAction();
                }
              })
            }
          />
        </div>
        {error && <p role="alert" className="rounded-xl bg-st-red-soft px-3 py-2 text-sm text-st-red">{error}</p>}
      </div>
    </>
  );
}
