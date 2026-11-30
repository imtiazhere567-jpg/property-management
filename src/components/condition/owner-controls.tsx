"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, ScanSearch, Send, Trash2 } from "lucide-react";
import {
  addItemAction,
  deleteItemAction,
  removeRoomPhotoAction,
  runComparisonAction,
  savePhotoAction,
  sendReportAction,
  startReportAction,
  updateItemAction,
  applySamplePhotosAction,
} from "@/app/dashboard/comparisons/actions";
import type { RoomSlot } from "@/lib/condition";
import { Select } from "@/components/select";
import { buttonClass, cx, inputClass } from "@/components/ui";
import { money } from "@/lib/format";
import { RoomPhotoGrid, type RoomPhoto } from "./room-photos";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const go = (fn: () => Promise<{ ok: boolean; error?: string; id?: string }>, after?: (id?: string) => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "Something went wrong.");
      after?.(r.id);
      router.refresh();
    });
  return { pending, error, go };
}

const Err = ({ error }: { error: string | null }) => (error ? <p role="alert" className="text-sm font-semibold text-st-red">{error}</p> : null);

/** Room photos saved straight to a lease (move-in for an existing tenant, or move-out). */
export function LeasePhotos({ leaseId, phase, slots, photos, before, disabled }: { leaseId: string; phase: "move_in" | "move_out"; slots: RoomSlot[]; photos: RoomPhoto[]; before?: RoomPhoto[]; disabled?: boolean }) {
  const { pending, error, go } = useAction();
  const [busyRoom, setBusyRoom] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <RoomPhotoGrid
        slots={slots}
        photos={photos}
        before={before}
        busyRoom={pending ? busyRoom : null}
        disabled={disabled || pending}
        sampleLabel={phase === "move_out" ? "Use demo move-out photos" : "Use demo photos"}
        addRooms={phase === "move_in" && !disabled}
        removeRooms={phase === "move_in" ? "added" : "none"}
        onSet={(room, url, source, label) => {
          setBusyRoom(room);
          go(() => savePhotoAction(leaseId, phase, room, url, source, label));
        }}
        onRemove={(room) => go(() => removeRoomPhotoAction(leaseId, phase, room))}
        onSamples={() => go(() => applySamplePhotosAction(leaseId, phase))}
      />
      <Err error={error} />
    </div>
  );
}

export function StartMoveOutButton({ leaseId, label = "Start move-out check" }: { leaseId: string; label?: string }) {
  const router = useRouter();
  const { pending, error, go } = useAction();
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" disabled={pending} onClick={() => go(() => startReportAction(leaseId), (id) => id && router.push(`/dashboard/comparisons/${id}`))} className={buttonClass("primary", "sm")}>
        <ScanSearch size={15} aria-hidden="true" /> {pending ? "Opening…" : label}
      </button>
      <Err error={error} />
    </div>
  );
}

export function CompareButton({ reportId, again, disabled }: { reportId: string; again?: boolean; disabled?: boolean }) {
  const { pending, error, go } = useAction();
  return (
    <div className="flex flex-col items-start gap-1.5">
      <button type="button" disabled={pending || disabled} onClick={() => go(() => runComparisonAction(reportId))} className={buttonClass(again ? "secondary" : "primary")}>
        <ScanSearch size={16} aria-hidden="true" /> {pending ? "Comparing photos…" : again ? "Compare again" : "Compare with AI"}
      </button>
      {pending && <p className="text-xs text-espresso-500">Looking at each room&apos;s before and after photo. This can take up to a minute.</p>}
      <Err error={error} />
    </div>
  );
}

export type EditableItem = { id: string; label: string; description: string; kind: "damage" | "wear"; costCents: number; include: boolean; source: "ai" | "owner"; confidence: number | null; severity: string };

/** One finding: charge it or not, and how much. */
export function ItemEditor({ item, editable }: { item: EditableItem; editable: boolean }) {
  const { pending, error, go } = useAction();
  const [cost, setCost] = useState(String(item.costCents / 100));
  const saveCost = () => {
    const cents = Math.round(parseFloat(cost.replace(/[$,]/g, "")) * 100);
    if (Number.isFinite(cents) && cents !== item.costCents) go(() => updateItemAction(item.id, { costCents: cents }));
  };
  return (
    <div className={cx("flex flex-col gap-2 rounded-xl border p-3", item.kind === "wear" ? "border-dashed border-sand-300 bg-sand-50" : item.include ? "border-sand-200 bg-white" : "border-sand-200 bg-sand-50 opacity-70")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold">{item.label}</p>
          <p className="text-[13px] text-espresso-600">{item.description}</p>
          <p className="mt-1 text-[11px] font-semibold text-espresso-500">
            {item.kind === "wear" ? "Normal wear and tear · not charged" : item.severity[0]!.toUpperCase() + item.severity.slice(1)}
            {item.source === "ai" && item.confidence != null ? ` · AI ${item.confidence}% sure` : item.source === "owner" ? " · added by you" : ""}
          </p>
        </div>
        {editable && (
          <button type="button" disabled={pending} onClick={() => go(() => deleteItemAction(item.id))} aria-label={`Remove ${item.label}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-espresso-500 hover:bg-sand-100">
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            size="sm"
            aria-label={`${item.label}: charge or wear`}
            value={item.kind === "wear" ? "wear" : item.include ? "charge" : "skip"}
            onChange={(v) => go(() => updateItemAction(item.id, v === "wear" ? { kind: "wear" } : v === "charge" ? { kind: "damage", include: true } : { kind: "damage", include: false }))}
            options={[
              { value: "charge", label: "Charge tenant" },
              { value: "skip", label: "Don't charge" },
              { value: "wear", label: "Normal wear" },
            ]}
            className="w-[160px]"
          />
          {item.kind === "damage" && item.include && (
            <label className="flex items-center gap-1.5 text-sm">
              <span className="text-espresso-500">$</span>
              <input value={cost} onChange={(e) => setCost(e.target.value)} onBlur={saveCost} onKeyDown={(e) => e.key === "Enter" && saveCost()} inputMode="decimal" aria-label={`${item.label} repair cost`} className="h-[34px] w-24 rounded-lg border border-sand-200 px-2 text-right font-bold tabular-nums outline-none focus:border-espresso-900" />
            </label>
          )}
        </div>
      ) : (
        item.kind === "damage" && item.include && <p className="text-sm font-bold tabular-nums">{money(item.costCents)}</p>
      )}
      <Err error={error} />
    </div>
  );
}

export function AddItemForm({ reportId, rooms }: { reportId: string; rooms: RoomSlot[] }) {
  const { pending, error, go } = useAction();
  const [open, setOpen] = useState(false);
  const [room, setRoom] = useState(rooms[0]?.room ?? "");
  const [label, setLabel] = useState("");
  const [cost, setCost] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={buttonClass("secondary", "sm", "self-start")}><Plus size={15} aria-hidden="true" /> Add damage yourself</button>;
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-sand-200 bg-white p-3">
      <div className="grid gap-2.5 sm:grid-cols-[180px_1fr_120px]">
        <Select aria-label="Room" value={room} onChange={setRoom} options={rooms.map((r) => ({ value: r.room, label: r.label }))} />
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What is damaged, e.g. Broken door handle" aria-label="Damage" className={inputClass} />
        <input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" placeholder="Cost $" aria-label="Repair cost in dollars" className={inputClass} />
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={() => go(() => addItemAction(reportId, { room, label, description: "", costCents: Math.round(parseFloat(cost || "0") * 100) }), () => { setLabel(""); setCost(""); setOpen(false); })} className={buttonClass("primary", "sm")}>Add</button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("secondary", "sm")}>Cancel</button>
      </div>
      <Err error={error} />
    </div>
  );
}

export function SendReportButton({ reportId, total, resend }: { reportId: string; total: number; resend?: boolean }) {
  const { pending, error, go } = useAction();
  return (
    <div className="flex flex-col items-end gap-1.5">
      <button type="button" disabled={pending} onClick={() => go(() => sendReportAction(reportId))} className={buttonClass("primary")}>
        <Send size={16} aria-hidden="true" /> {pending ? "Sending…" : `${resend ? "Send revised check" : "Send to tenant"} · ${money(total)}`}
      </button>
      <Err error={error} />
    </div>
  );
}
