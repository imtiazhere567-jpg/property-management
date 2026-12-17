"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Banknote, Check, Landmark, Send } from "lucide-react";
import { Select } from "@/components/select";
import { createAgreementAction, createPropertyAction, logPaymentAction, updatePropertyAction, type ActionResult } from "@/app/dashboard/actions";
import { Field, buttonClass, cx, inputClass } from "@/components/ui";
import { addDays, addMonths, money } from "@/lib/format";
import { samplePhoto, type RoomSlot } from "@/lib/condition";
import { DatePicker } from "@/components/date-picker";
import { RoomPhotoGrid, type RoomPhoto } from "@/components/condition/room-photos";

function Notice({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return state.ok ? (
    <p role="status" className="flex items-center gap-2 rounded-xl bg-st-green-soft px-3.5 py-2.5 text-sm font-semibold text-st-green"><Check size={16} aria-hidden="true" />{state.message ?? "Saved."}</p>
  ) : (
    <p role="alert" className="rounded-xl bg-st-red-soft px-3.5 py-2.5 text-sm font-semibold text-st-red">{state.error}</p>
  );
}

/* ---------------- New agreement ---------------- */
export type TenantOption = { id: string; name: string; company: string | null; phone: string; email: string; avatarColor: string; place: string | null };

export function NewAgreementForm({ unitId, slots, rentCents, commercial, defaultStart, tenants = [] }: { unitId: string; slots: RoomSlot[]; rentCents: number; commercial: boolean; defaultStart: string; tenants?: TenantOption[] }) {
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [existingId, setExistingId] = useState("");
  const picked = tenants.find((t) => t.id === existingId);
  const [photos, setPhotos] = useState<RoomPhoto[]>([]);
  const router = useRouter();
  const [state, action, pending] = useActionState(createAgreementAction, null);
  const [start, setStart] = useState(defaultStart);
  const [months, setMonths] = useState(commercial ? 36 : 12);
  const [rent, setRent] = useState(String(rentCents / 100));
  const end = start ? addDays(addMonths(start, months), -1) : "";
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  if (state?.ok) return <Notice state={state} />;
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="unitId" value={unitId} />
      <input type="hidden" name="tenantMode" value={mode} />
      <div role="radiogroup" aria-label="Tenant" className="grid grid-cols-2 gap-1 rounded-xl bg-sand-100 p-1 sm:max-w-[420px]">
        {([["new", "New tenant"], ["existing", "Existing tenant"]] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={cx("h-10 rounded-lg text-sm font-bold", mode === v ? "bg-white shadow-[var(--shadow-card)]" : "text-espresso-600")}>{l}</button>
        ))}
      </div>
      {mode === "existing" ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Tenant</legend>
          <input type="hidden" name="existingTenantId" value={existingId} />
          <Select
            aria-label="Existing tenant"
            value={existingId}
            onChange={setExistingId}
            placeholder="Choose a tenant…"
            searchable
            searchPlaceholder="Search name, business, phone or unit"
            options={tenants.map((t) => ({ value: t.id, label: t.company ?? t.name, description: `${t.company ? `${t.name} · ` : ""}${t.place ?? "no current lease"}`, avatar: { name: t.name, color: t.avatarColor } }))}
          />
          {picked && <p className="rounded-xl bg-sand-100 px-3.5 py-2.5 text-sm text-espresso-600">The agreement goes to <b className="text-espresso-900">{picked.name}</b> at {picked.phone} and {picked.email}, using their saved message preferences.</p>}
        </fieldset>
      ) : (
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Tenant</legend>
        <Field label="Full name" htmlFor="name"><input id="name" name="name" required autoComplete="off" placeholder="e.g. Jordan Ellis" className={inputClass} /></Field>
        {commercial && <Field label="Business name" htmlFor="company" help="Optional"><input id="company" name="company" placeholder="e.g. Ellis Design Studio" className={inputClass} /></Field>}
        <Field label="Mobile phone" htmlFor="phone" help="US number. Messages arrive on the demo phone."><input id="phone" name="phone" required inputMode="tel" placeholder="(512) 555-0142" className={inputClass} /></Field>
        <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" required placeholder="jordan@example.com" className={inputClass} /></Field>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-[13px] font-semibold">Consent to text messages (A2P 10DLC)</span>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" name="whatsappOptIn" defaultChecked className="size-5 accent-terracotta-500" /> Tenant agreed to WhatsApp messages</label>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" name="smsOptIn" defaultChecked className="size-5 accent-terracotta-500" /> Tenant agreed to SMS messages</label>
        </div>
      </fieldset>
      )}
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Terms</legend>
        <Field label="Monthly rent ($)" htmlFor="rent"><input id="rent" name="rent" required inputMode="decimal" value={rent} onChange={(e) => setRent(e.target.value)} className={inputClass} /></Field>
        <Field label="Security deposit ($)" htmlFor="deposit" help={commercial ? "Typically 2 months for commercial" : "Typically 1 month"}>
          <input id="deposit" name="deposit" inputMode="decimal" defaultValue={String((rentCents / 100) * (commercial ? 2 : 1))} className={inputClass} />
        </Field>
        <Field label="Rent due on day" htmlFor="dueDay">
          <Select id="dueDay" name="dueDay" defaultValue="1" options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: ordinal(i + 1), description: i === 0 ? "most common" : undefined }))} />
        </Field>
        <Field label="Start date" htmlFor="startDate">
          <DatePicker id="startDate" name="startDate" label="Start date" value={start} onChange={setStart} quick={[{ label: "1st of next month", date: defaultStart }, { label: "Month after", date: addMonths(defaultStart, 1) }, { label: "15th", date: `${defaultStart.slice(0, 8)}15` }]} />
        </Field>
        <Field label="Length" htmlFor="months">
          <Select id="months" value={String(months)} onChange={(v) => setMonths(Number(v))} options={[6, 12, 24, 36, 60].map((m) => ({ value: String(m), label: `${m} months`, description: m === 12 ? "residential" : m === 36 ? "commercial" : undefined }))} />
        </Field>
        <Field label="End date" htmlFor="endDate" help="Worked out from the start date and length">
          <DatePicker id="endDate" name="endDate" label="End date" value={end} readOnly />
        </Field>
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-xs font-bold tracking-wide text-espresso-500 uppercase">Move-in condition photos</legend>
        <p className="-mt-1 text-[13px] text-espresso-600">One photo per room. The list starts from the unit&apos;s rooms: remove any it doesn&apos;t have, and add others (pick from the list or type a name). The photos go with the agreement, the tenant confirms them when signing, and at move-out the new photos are compared against them.</p>
        <input type="hidden" name="photos" value={JSON.stringify(photos)} />
        <RoomPhotoGrid
          slots={slots}
          photos={photos}
          addRooms
          removeRooms="all"
          onSet={(room, url, source, label) => setPhotos((p) => [...p.filter((x) => x.room !== room), { room, label, url, source }])}
          onRemove={(room) => setPhotos((p) => p.filter((x) => x.room !== room))}
          onSamples={(shown) => setPhotos((p) => [...p, ...shown.filter((s) => s.scene && !p.some((x) => x.room === s.room)).map((s) => ({ room: s.room, label: s.label, url: samplePhoto(shown, s.room, "move_in")!, source: "sample" as const }))])}
        />
      </fieldset>
      <Notice state={state} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          <Send size={16} aria-hidden="true" /> {pending ? "Sending…" : "Send agreement by WhatsApp & SMS"}
        </button>
        <span className="text-[13px] text-espresso-500">The tenant signs on their phone; the unit turns Rented the moment they do.</span>
      </div>
    </form>
  );
}

/* ---------------- Edit property ---------------- */
export type EditableProperty = {
  id: string; kind: string; name: string; address: string; city: string; state: string;
  lateFeeType: "flat" | "percent" | "none"; lateFeeValue: number; graceDays: number; depositReturnDays: number;
  unit: { rentCents: number; sqft: number | null; bedrooms: number | null; bathrooms: number | null } | null;
};

export function EditPropertyForm({ prop, onDone }: { prop: EditableProperty; onDone: () => void }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(updatePropertyAction, null);
  useEffect(() => {
    if (state?.ok) {
      router.refresh();
      onDone();
    }
  }, [state, router, onDone]);
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={prop.id} />
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Details</legend>
        <Field label="Name" htmlFor="e-name"><input id="e-name" name="name" required defaultValue={prop.name} className={inputClass} /></Field>
        <Field label="Street address" htmlFor="e-address"><input id="e-address" name="address" defaultValue={prop.address} className={inputClass} /></Field>
        <Field label="City" htmlFor="e-city"><input id="e-city" name="city" required defaultValue={prop.city} className={inputClass} /></Field>
        <Field label="State" htmlFor="e-state"><input id="e-state" name="state" required maxLength={2} defaultValue={prop.state} className={cx(inputClass, "uppercase")} /></Field>
      </fieldset>
      {prop.unit && (
        <fieldset className="grid gap-4 sm:grid-cols-4">
          <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">{prop.kind === "house" ? "House" : "Shop"}</legend>
          <Field label="Asking rent ($/mo)" htmlFor="e-rent"><input id="e-rent" name="rent" inputMode="decimal" defaultValue={String(prop.unit.rentCents / 100)} className={inputClass} /></Field>
          <Field label="Size (sq ft)" htmlFor="e-sqft"><input id="e-sqft" name="sqft" type="number" min={0} defaultValue={prop.unit.sqft ?? ""} className={inputClass} /></Field>
          {prop.kind === "house" && (
            <>
              <Field label="Bedrooms" htmlFor="e-bed"><input id="e-bed" name="bedrooms" type="number" min={0} max={10} defaultValue={prop.unit.bedrooms ?? ""} className={inputClass} /></Field>
              <Field label="Bathrooms" htmlFor="e-bath"><input id="e-bath" name="bathrooms" type="number" min={0} max={10} defaultValue={prop.unit.bathrooms ?? ""} className={inputClass} /></Field>
            </>
          )}
        </fieldset>
      )}
      <fieldset className="grid gap-4 sm:grid-cols-4">
        <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Rent rules</legend>
        <LateFeeFields defaultType={prop.lateFeeType} defaultValue={prop.lateFeeType === "none" ? "" : String(prop.lateFeeValue / 100)} />
        <Field label="Grace period (days)" htmlFor="e-grace"><input id="e-grace" name="graceDays" type="number" min={0} max={15} defaultValue={prop.graceDays} className={inputClass} /></Field>
        <Field label="Deposit return (days)" htmlFor="e-dep"><input id="e-dep" name="depositReturnDays" type="number" min={1} max={60} defaultValue={prop.depositReturnDays} className={inputClass} /></Field>
      </fieldset>
      <Notice state={state?.ok ? null : state} />
      <div className="flex gap-2.5">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>{pending ? "Saving…" : "Save changes"}</button>
        <button type="button" onClick={onDone} className={buttonClass("secondary")}>Cancel</button>
      </div>
    </form>
  );
}

/** Late fee type and amount; "No late fee" turns the amount off. */
function LateFeeFields({ defaultType, defaultValue }: { defaultType: "flat" | "percent" | "none"; defaultValue: string }) {
  const [type, setType] = useState<string>(defaultType);
  return (
    <>
      <Field label="Late fee type" htmlFor="lateFeeType">
        <Select
          id="lateFeeType"
          name="lateFeeType"
          value={type}
          onChange={setType}
          options={[
            { value: "flat", label: "Flat amount", description: "e.g. $75" },
            { value: "percent", label: "Percent of rent", description: "e.g. 5%" },
            { value: "none", label: "No late fee", description: "reminders only" },
          ]}
        />
      </Field>
      <Field label={type === "percent" ? "Late fee (%)" : "Late fee ($)"} htmlFor="lateFeeValue">
        <input id="lateFeeValue" name="lateFeeValue" inputMode="decimal" defaultValue={defaultValue} disabled={type === "none"} placeholder={type === "none" ? "None" : undefined} className={cx(inputClass, type === "none" && "bg-sand-50 text-espresso-500")} />
      </Field>
    </>
  );
}

/* ---------------- Log payment ---------------- */
export function LogPaymentForm({ charges }: { charges: { id: string; label: string; balance: number }[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(logPaymentAction, null);
  const [chargeId, setChargeId] = useState(charges[0]?.id ?? "");
  const selected = charges.find((c) => c.id === chargeId);
  const [amount, setAmount] = useState(selected ? String(selected.balance / 100) : "");
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  if (charges.length === 0) return <p className="text-sm text-espresso-500">Nothing is owed right now.</p>;
  return (
    <form action={action} className="flex flex-col gap-3.5">
      <Field label="Apply to" htmlFor="chargeId">
        <Select
          id="chargeId"
          name="chargeId"
          value={chargeId}
          onChange={(v) => {
            setChargeId(v);
            const c = charges.find((x) => x.id === v);
            if (c) setAmount(String(c.balance / 100));
          }}
          options={charges.map((c) => ({ value: c.id, label: c.label, description: `${money(c.balance)} owed` }))}
        />
      </Field>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Amount ($)" htmlFor="amount"><input id="amount" name="amount" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} /></Field>
        <Field label="Method" htmlFor="method">
          <Select
            id="method"
            name="method"
            defaultValue="cash"
            options={[
              { value: "cash", label: "Cash", icon: <Banknote size={16} /> },
              { value: "ach", label: "Bank transfer", icon: <Landmark size={16} /> },
            ]}
          />
        </Field>
      </div>
      <Field label="Reference" htmlFor="reference" help="Optional, e.g. bank transfer reference"><input id="reference" name="reference" className={inputClass} /></Field>
      <Notice state={state} />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "self-start")}>{pending ? "Saving…" : "Log payment & send receipt"}</button>
    </form>
  );
}

/* ---------------- New property ---------------- */
const STATE_DEFAULTS: Record<string, { grace: number; deposit: number }> = { TX: { grace: 2, deposit: 30 }, CA: { grace: 5, deposit: 21 }, FL: { grace: 5, deposit: 30 }, AZ: { grace: 5, deposit: 14 }, NY: { grace: 5, deposit: 14 } };
const STATES: [string, string][] = [
  ["AZ", "Arizona"], ["CA", "California"], ["CO", "Colorado"], ["FL", "Florida"], ["GA", "Georgia"],
  ["IL", "Illinois"], ["NV", "Nevada"], ["NY", "New York"], ["NC", "North Carolina"], ["TN", "Tennessee"],
  ["TX", "Texas"], ["UT", "Utah"], ["WA", "Washington"],
];
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;

export function NewPropertyForm() {
  const router = useRouter();
  const [state, action, pending] = useActionState(createPropertyAction, null);
  const [kind, setKind] = useState<"house" | "plaza" | "shop">("plaza");
  const [st, setSt] = useState("TX");
  const [floors, setFloors] = useState(3);
  const [perFloor, setPerFloor] = useState(4);
  const d = STATE_DEFAULTS[st] ?? { grace: 5, deposit: 30 };
  useEffect(() => {
    if (state?.ok && state.id) router.push(`/dashboard/properties/${state.id}`);
  }, [state, router]);
  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Type</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {([
            ["house", "House", "One home, rented as a whole"],
            ["plaza", "Plaza", "A building with floors of shops and offices"],
            ["shop", "Shop", "A single standalone shop"],
          ] as const).map(([k, label, text]) => (
            <label key={k} className={cx("flex cursor-pointer flex-col gap-1 rounded-2xl border p-4", kind === k ? "border-terracotta-500 bg-terracotta-50" : "border-sand-200 bg-white")}>
              <span className="flex items-center gap-2 font-bold"><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="accent-terracotta-500" />{label}</span>
              <span className="text-[13px] text-espresso-500">{text}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Location</legend>
        <Field label={kind === "house" ? "Street address (used as the name)" : "Name"} htmlFor="name"><input id="name" name="name" required placeholder={kind === "plaza" ? "e.g. Westgate Commerce Plaza" : kind === "shop" ? "e.g. Elm Street Shop" : "e.g. 812 Maple Ridge Dr"} className={inputClass} /></Field>
        {kind !== "house" && <Field label="Street address" htmlFor="address"><input id="address" name="address" placeholder="e.g. 5100 W William Cannon Dr" className={inputClass} /></Field>}
        <Field label="City" htmlFor="city"><input id="city" name="city" required placeholder="Austin" className={inputClass} /></Field>
        <Field label="State" htmlFor="state" help="Sets the default grace period and deposit deadline">
          <Select id="state" name="state" value={st} onChange={setSt} searchable searchPlaceholder="Search states" options={STATES.map(([code, label]) => ({ value: code, label, description: code }))} />
        </Field>
      </fieldset>
      {kind === "plaza" ? (
        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Units</legend>
          <Field label="Floors" htmlFor="floors"><input id="floors" name="floors" type="number" min={1} max={20} value={floors} onChange={(e) => setFloors(Number(e.target.value))} className={inputClass} /></Field>
          <Field label="Units per floor" htmlFor="unitsPerFloor"><input id="unitsPerFloor" name="unitsPerFloor" type="number" min={1} max={30} value={perFloor} onChange={(e) => setPerFloor(Number(e.target.value))} className={inputClass} /></Field>
          <Field label="Asking rent per unit ($)" htmlFor="rent"><input id="rent" name="rent" inputMode="decimal" defaultValue="1800" className={inputClass} /></Field>
          <p className="text-[13px] text-espresso-500 sm:col-span-3">Creates {floors * perFloor} units: shops on the ground floor (G-01, G-02…), offices above (1-01, 2-01…). You can change each unit&apos;s rent later.</p>
        </fieldset>
      ) : (
        <fieldset className="grid gap-4 sm:grid-cols-4">
          <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Details</legend>
          <Field label="Asking rent ($)" htmlFor="rent"><input id="rent" name="rent" inputMode="decimal" defaultValue={kind === "house" ? "2100" : "2900"} className={inputClass} /></Field>
          <Field label="Size (sq ft)" htmlFor="sqft"><input id="sqft" name="sqft" inputMode="numeric" defaultValue={kind === "house" ? "1600" : "1200"} className={inputClass} /></Field>
          {kind === "house" && (
            <>
              <Field label="Bedrooms" htmlFor="bedrooms"><input id="bedrooms" name="bedrooms" type="number" min={0} max={10} defaultValue={3} className={inputClass} /></Field>
              <Field label="Bathrooms" htmlFor="bathrooms"><input id="bathrooms" name="bathrooms" type="number" min={0} max={10} defaultValue={2} className={inputClass} /></Field>
            </>
          )}
        </fieldset>
      )}
      <fieldset className="grid gap-4 sm:grid-cols-4" key={`${st}-${kind}`}>
        <legend className="mb-3 text-xs font-bold tracking-wide text-espresso-500 uppercase">Rent rules ({st})</legend>
        <LateFeeFields defaultType={kind === "house" ? "flat" : "percent"} defaultValue={kind === "house" ? "75" : "5"} />
        <Field label="Grace period (days)" htmlFor="graceDays"><input id="graceDays" name="graceDays" type="number" min={0} max={15} defaultValue={kind === "house" ? d.grace : 5} className={inputClass} /></Field>
        <Field label="Deposit return (days)" htmlFor="depositReturnDays"><input id="depositReturnDays" name="depositReturnDays" type="number" min={1} max={60} defaultValue={d.deposit} className={inputClass} /></Field>
      </fieldset>
      <Notice state={state?.ok ? null : state} />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "self-start")}>{pending ? "Saving…" : "Add property"}</button>
    </form>
  );
}
