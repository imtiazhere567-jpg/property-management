"use client";

import { useState, useTransition } from "react";
import { ArrowLeft, Bath, BedDouble, Camera, Check, Landmark, Ruler, Wallet } from "lucide-react";
import type { PhoneData } from "@/lib/server/phone-data";
import { respondMoveOutAction } from "@/app/phone/actions";
import { cx } from "@/components/ui";
import { formatDate, money } from "@/lib/format";

type Lease = NonNullable<PhoneData["renter"]>["leases"][number];
type Report = NonNullable<PhoneData["renter"]>["reports"][number];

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

/** Property details and the move-in photos the tenant accepts by signing. */
export function PremisesDetails({ lease }: { lease: Lease }) {
  const [open, setOpen] = useState<string | null>(null);
  const u = lease.unit;
  const facts = [
    u.bedrooms ? { icon: BedDouble, text: `${u.bedrooms} bedroom${u.bedrooms > 1 ? "s" : ""}` } : null,
    u.bathrooms ? { icon: Bath, text: `${u.bathrooms} bath${u.bathrooms > 1 ? "s" : ""}` } : null,
    u.sqft ? { icon: Ruler, text: `${u.sqft.toLocaleString()} sq ft` } : null,
  ].filter(Boolean) as { icon: typeof Bath; text: string }[];
  const photo = lease.moveInPhotos.find((p) => p.room === open);
  return (
    <div className="rounded-2xl border border-sand-200 bg-white p-4">
      <p className="text-xs font-bold tracking-wide text-espresso-500 uppercase">The property</p>
      <p className="mt-1 font-display text-[17px] font-extrabold">{lease.place}</p>
      <p className="text-[13px] text-espresso-600">{lease.address}</p>
      <p className="mt-1 text-[13px] text-espresso-600 capitalize">{u.unitType}{u.kind === "plaza" && u.floor != null ? ` · ${u.floor === 0 ? "ground floor" : `floor ${u.floor}`}` : ""}</p>
      {facts.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-2">
          {facts.map((f) => <li key={f.text} className="flex items-center gap-1.5 rounded-full bg-sand-100 px-2.5 py-1 text-xs font-semibold"><f.icon size={13} aria-hidden="true" />{f.text}</li>)}
        </ul>
      )}
      <div className="mt-4 border-t border-sand-200 pt-3">
        <p className="flex items-center gap-1.5 text-[13px] font-bold"><Camera size={14} aria-hidden="true" /> Condition at move-in</p>
        {lease.moveInPhotos.length === 0 ? (
          <p className="mt-1 text-[12.5px] text-espresso-500">No condition photos were added.</p>
        ) : (
          <>
            <p className="mt-0.5 text-[12.5px] text-espresso-500">Photos of each room as you get it. At move-out the same rooms are photographed again and compared with these.</p>
            <ul className="mt-2.5 grid grid-cols-2 gap-2">
              {lease.moveInPhotos.map((p) => (
                <li key={p.room}>
                  <button type="button" onClick={() => setOpen(p.room)} className="block w-full text-left">
                    <img src={p.url} alt={`${p.label} at move-in`} className="aspect-[4/3] w-full rounded-xl object-cover" />
                    <span className="mt-0.5 block text-[11.5px] font-semibold text-espresso-600">{p.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {photo && (
        <button type="button" onClick={() => setOpen(null)} aria-label="Close photo" className="absolute inset-0 z-30 flex flex-col justify-center bg-black/90 p-3">
          <img src={photo.url} alt={`${photo.label} at move-in`} className="w-full rounded-xl" />
          <span className="mt-2 text-center text-sm font-semibold text-white">{photo.label} · tap to close</span>
        </button>
      )}
    </div>
  );
}

/** The itemized move-out check: before / after per item, approve and choose how to pay, or dispute. */
export function MoveOutScreen({ data, id, back, afterAction, openInvoice }: { data: PhoneData; id?: string; back: () => void; afterAction: () => Promise<void>; openInvoice: (chargeId: string) => void }) {
  const r = data.renter?.reports.find((x) => x.id === id) ?? data.renter?.reports[0];
  const [mode, setMode] = useState<"view" | "approve" | "dispute">("view");
  const [settlement, setSettlement] = useState<"deposit" | "separate">("deposit");
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ src: string; label: string } | null>(null);
  if (!r) return <><Top title="Move-out check" back={back} /><p className="p-6 text-sm text-espresso-500">No move-out check yet.</p></>;

  const damage = r.items.filter((i) => i.kind === "damage" && i.include);
  const wear = r.items.filter((i) => i.kind === "wear");
  const fromDeposit = Math.min(r.totalCents, r.depositCents);
  const submit = (decision: "approve" | "dispute") =>
    start(async () => {
      setError(null);
      const res = await respondMoveOutAction(data.user.id, r.id, decision, settlement, comment);
      if (!res.ok) return setError(res.error);
      setMode("view");
      await afterAction();
    });

  return (
    <div className="relative">
      <Top title="Move-out check" sub={`#${r.number} · ${r.place}`} back={back} />
      <div className="flex flex-col gap-3.5 px-4 pt-1 pb-6">
        <Status r={r} openInvoice={openInvoice} />

        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-espresso-800 p-4 text-white">
          <div><p className="text-[11px] text-sand-300">Deposit</p><p className="font-display text-[17px] font-extrabold">{money(r.depositCents)}</p></div>
          <div><p className="text-[11px] text-sand-300">Damage</p><p className="font-display text-[17px] font-extrabold">{money(r.totalCents)}</p></div>
          <div>
            <p className="text-[11px] text-sand-300">{r.settlement === "separate" ? "Refund" : r.totalCents > r.depositCents ? "Still owed" : "Refund"}</p>
            <p className="font-display text-[17px] font-extrabold">{r.settlement === "separate" ? money(r.depositCents) : r.totalCents > r.depositCents ? money(r.totalCents - r.depositCents) : money(r.depositCents - r.totalCents)}</p>
          </div>
        </div>

        {damage.length === 0 && <p className="rounded-2xl bg-st-green-soft p-4 text-sm font-semibold text-st-green">No damage found. Your full deposit comes back to you.</p>}

        {damage.map((i) => {
          const room = r.rooms.find((x) => x.room === i.room);
          return (
            <div key={i.id} className="rounded-2xl border border-sand-200 bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold tracking-wide text-espresso-500 uppercase">{i.roomLabel}</p>
                  <p className="font-bold">{i.label}</p>
                </div>
                <p className="font-display text-[17px] font-extrabold">{money(i.costCents)}</p>
              </div>
              <p className="mt-0.5 text-[13px] text-espresso-600">{i.description}</p>
              {room && (room.before || room.after) && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {[["Move-in", room.before], ["Move-out", room.after]].map(([label, src]) => (
                    <figure key={label} className="m-0">
                      {src ? (
                        <button type="button" onClick={() => setZoom({ src: src as string, label: `${i.roomLabel}, ${label}` })} className="block w-full"><img src={src as string} alt={`${i.roomLabel}, ${label}`} className="aspect-[4/3] w-full rounded-lg object-cover" /></button>
                      ) : <div className="grid aspect-[4/3] place-items-center rounded-lg bg-sand-100 text-[11px] text-espresso-500">No photo</div>}
                      <figcaption className="mt-0.5 text-center text-[11px] font-semibold text-espresso-500">{label}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {wear.length > 0 && (
          <div className="rounded-2xl border border-dashed border-sand-300 bg-white p-3.5">
            <p className="text-[13px] font-bold">Normal wear and tear · not charged</p>
            <ul className="mt-1 list-disc pl-4 text-[12.5px] text-espresso-600">{wear.map((w) => <li key={w.id}>{w.roomLabel}: {w.label}</li>)}</ul>
          </div>
        )}

        {r.status === "sent" && mode === "view" && (
          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={() => setMode("approve")} className="h-12 rounded-xl bg-terracotta-500 font-bold text-white">{damage.length ? "Approve" : "Confirm"}</button>
            {damage.length > 0 && <button type="button" onClick={() => setMode("dispute")} className="h-12 rounded-xl border border-sand-200 bg-white font-bold">I don&apos;t agree</button>}
          </div>
        )}

        {r.status === "sent" && mode === "approve" && (
          <div className="flex flex-col gap-2.5 rounded-2xl border border-sand-200 bg-white p-4">
            {damage.length > 0 ? (
              <>
                <p className="font-bold">How do you want to pay {money(r.totalCents)}?</p>
                {([
                  ["deposit", Wallet, "Take it from my deposit", r.totalCents > r.depositCents ? `${money(fromDeposit)} from the deposit, ${money(r.totalCents - fromDeposit)} still to pay.` : `${money(r.depositCents - r.totalCents)} of your deposit is refunded.`],
                  ["separate", Landmark, "I'll pay it myself", `Pay ${money(r.totalCents)} by cash or bank transfer and get your full ${money(r.depositCents)} deposit back.`],
                ] as const).map(([value, Icon, title, text]) => (
                  <label key={value} className={cx("flex cursor-pointer gap-3 rounded-xl border-2 p-3", settlement === value ? "border-terracotta-500 bg-terracotta-50" : "border-sand-200")}>
                    <input type="radio" name="settle" value={value} checked={settlement === value} onChange={() => setSettlement(value)} className="sr-only" />
                    <Icon size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-terracotta-700" />
                    <span><b className="block text-sm">{title}</b><span className="text-[12.5px] text-espresso-600">{text}</span></span>
                  </label>
                ))}
              </>
            ) : (
              <p className="text-sm">Confirm the move-out check. Your landlord returns your full deposit.</p>
            )}
            {error && <p role="alert" className="text-sm font-semibold text-st-red">{error}</p>}
            <button type="button" disabled={pending} onClick={() => submit("approve")} className="h-12 rounded-xl bg-terracotta-500 font-bold text-white disabled:opacity-50">{pending ? "Sending…" : "Approve and send"}</button>
            <button type="button" onClick={() => setMode("view")} className="h-11 rounded-xl font-bold text-espresso-600">Back</button>
          </div>
        )}

        {r.status === "sent" && mode === "dispute" && (
          <div className="flex flex-col gap-2.5 rounded-2xl border border-sand-200 bg-white p-4">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              What do you disagree with?
              <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} placeholder="e.g. The stain on the rug was there when I moved in." className="rounded-xl border border-sand-300 p-3 text-[14px] font-normal" />
            </label>
            {error && <p role="alert" className="text-sm font-semibold text-st-red">{error}</p>}
            <button type="button" disabled={pending} onClick={() => submit("dispute")} className="h-12 rounded-xl bg-espresso-900 font-bold text-white disabled:opacity-50">{pending ? "Sending…" : "Send to landlord"}</button>
            <button type="button" onClick={() => setMode("view")} className="h-11 rounded-xl font-bold text-espresso-600">Back</button>
          </div>
        )}
      </div>
      {zoom && (
        <button type="button" onClick={() => setZoom(null)} aria-label="Close photo" className="absolute inset-0 z-30 flex min-h-full flex-col justify-start bg-black/90 p-3 pt-24">
          <img src={zoom.src} alt={zoom.label} className="w-full rounded-xl" />
          <span className="mt-2 text-center text-sm font-semibold text-white">{zoom.label} · tap to close</span>
        </button>
      )}
    </div>
  );
}

function Status({ r, openInvoice }: { r: Report; openInvoice: (id: string) => void }) {
  if (r.status === "sent") return <p className="rounded-2xl bg-st-blue-soft px-4 py-3 text-[13px] text-st-blue">Your landlord compared the move-out photos with the ones from move-in. Please check each item below.</p>;
  if (r.status === "disputed") return <p className="rounded-2xl bg-st-amber-soft px-4 py-3 text-[13px] text-st-amber">You disagreed: &ldquo;{r.tenantComment}&rdquo; Your landlord will review it and send a revised check.</p>;
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-st-green-soft px-4 py-3 text-[13px] text-st-green">
      <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="flex-1">
        <p className="font-bold">{r.status === "settled" ? "Settled" : "Approved"}{r.settlement ? ` · ${r.settlement === "deposit" ? "paid from your deposit" : "you pay separately"}` : ""}</p>
        {r.chargeId && <button type="button" onClick={() => openInvoice(r.chargeId!)} className="mt-1 font-semibold underline">View the invoice</button>}
        {r.sentOn && <p className="mt-0.5 text-espresso-600">Sent {formatDate(r.sentOn)}</p>}
      </div>
    </div>
  );
}
