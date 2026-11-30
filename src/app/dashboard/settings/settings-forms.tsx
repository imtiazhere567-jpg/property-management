"use client";

import { useState, useTransition, type ReactNode } from "react";
import {
  AlarmClock, BadgeDollarSign, Banknote, Bot, CalendarClock, CalendarDays, Check, CreditCard, FileText, Mail, MessageCircle,
  MessageSquareText, Receipt, Repeat, Save, TriangleAlert,
} from "lucide-react";
import type { AutomationSettings, GeneralSettings } from "@/lib/app-settings";
import type { IntegrationView } from "@/lib/server/integrations";
import { Select } from "@/components/select";
import { Badge, Card, CardHeader, buttonClass, cx, inputClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { saveAutomationAction, saveGeneralAction } from "./actions";

type Note = { ok: boolean; text: string } | null;

/* ---------- small pieces ---------- */

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx("relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors", on ? "bg-terracotta-500" : "bg-sand-300")}
    >
      <span className={cx("inline-block size-5 rounded-full bg-white shadow transition-transform", on ? "translate-x-6" : "translate-x-1")} />
    </button>
  );
}

function Days({ value, onChange, min, max, label, disabled, unit }: { value: number; onChange: (v: number) => void; min: number; max: number; label: string; disabled?: boolean; unit: string }) {
  return (
    <label className={cx("inline-flex items-center gap-2 text-sm", disabled && "opacity-50")}>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-9 w-16 rounded-lg border border-sand-200 bg-white px-2 text-center font-bold tabular-nums outline-none focus:border-espresso-900"
      />
      <span className="whitespace-nowrap text-espresso-600">{unit}</span>
    </label>
  );
}

function Status({ state }: { state: Note }) {
  if (!state) return null;
  return (
    <p role="status" className={cx("text-sm font-semibold", state.ok ? "text-st-green" : "text-st-red")}>
      {state.ok && <Check size={15} className="mr-1 inline" aria-hidden="true" />}
      {state.text}
    </p>
  );
}

function Row({ icon: Icon, title, text, on, onToggle, children, channels }: { icon: typeof Mail; title: string; text: ReactNode; on: boolean; onToggle: (v: boolean) => void; children?: ReactNode; channels: string }) {
  return (
    <li className={cx("flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center", on ? "border-sand-200 bg-white" : "border-dashed border-sand-300 bg-sand-50")}>
      <span className={cx("grid size-11 shrink-0 place-items-center rounded-xl", on ? "bg-terracotta-100 text-terracotta-700" : "bg-sand-100 text-espresso-500")}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 font-bold">
          {title}
          <span className="text-xs font-semibold text-espresso-500">{channels}</span>
        </p>
        <p className="mt-0.5 text-[13px] text-espresso-600">{text}</p>
      </div>
      <div className="flex items-center gap-4">
        {children}
        <Toggle on={on} onChange={onToggle} label={`${title}: ${on ? "on" : "off"}`} />
      </div>
    </li>
  );
}

function SaveBar({ state, pending, dirty, onSave, onDiscard, label }: { state: Note; pending: boolean; dirty: boolean; onSave: () => void; onDiscard?: () => void; label: string }) {
  if (!dirty && !state) return null;
  return (
    <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-sand-200 bg-white/95 p-3 shadow-[var(--shadow-pop)] backdrop-blur">
      <span className="mr-auto text-sm text-espresso-500">{dirty ? "You have unsaved changes." : "All changes saved."}</span>
      <Status state={state} />
      {dirty && onDiscard && <button type="button" onClick={onDiscard} className={buttonClass("secondary")}>Discard</button>}
      <button type="button" disabled={pending || !dirty} onClick={onSave} className={buttonClass("primary")}>
        <Save size={16} aria-hidden="true" /> {pending ? "Saving…" : label}
      </button>
    </div>
  );
}

/* ---------- Reminders ---------- */

const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h! < 12 ? "AM" : "PM"}`;
};

export function RemindersForm({ initial, sendTime }: { initial: AutomationSettings; sendTime: string }) {
  const [saved, setSaved] = useState(initial);
  const [a, setA] = useState(initial);
  const [state, setState] = useState<Note>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof AutomationSettings>(k: K, v: Partial<AutomationSettings[K]>) => {
    setState(null);
    setA((prev) => ({ ...prev, [k]: { ...prev[k], ...v } }));
  };
  const dirty = JSON.stringify(a) !== JSON.stringify(saved);

  // The rent cycle drawn as a strip of days around the due date (example grace period: 3 days).
  const lateDay = 4;
  const marks = [
    a.invoice.on && { day: -a.invoice.daysBefore, label: "Invoice", kind: "before" },
    a.preReminder.on && { day: -a.preReminder.daysBefore, label: "Reminder", kind: "before" },
    { day: 0, label: a.dueDay.on ? "Due + reminder" : "Due date", kind: "due" },
    (a.lateNotice.on || a.lateFee.on) && { day: lateDay, label: a.lateFee.on ? "Late fee" : "Late notice", kind: "late" },
    ...(a.followUps.on
      ? Array.from({ length: Math.min(a.followUps.max, 6) }, (_, i) => ({ day: lateDay + a.followUps.everyDays * (i + 1), label: i + 1 === a.followUps.max ? "Final" : `Follow-up ${i + 1}`, kind: "late" }))
      : []),
  ].filter(Boolean) as { day: number; label: string; kind: "before" | "due" | "late" }[];
  const minDay = Math.min(...marks.map((m) => m.day), -3);
  const maxDay = Math.max(...marks.map((m) => m.day), 6);
  const pos = (d: number) => ((d - minDay) / (maxDay - minDay)) * 100;
  const when = (d: number) => (d === 0 ? "on the due date" : d < 0 ? `${-d} days before` : `${d} days after`);

  return (
    <div className="flex flex-col gap-5">
      <Card aria-labelledby="cycle-h">
        <CardHeader id="cycle-h" title="Your rent cycle" sub={`What a tenant receives around the due date. Messages go out at ${clock(sendTime)}. Late steps start after each property's grace period (3 days in this example).`} />
        <div className="px-6 pt-12 pb-14">
          <div className="relative h-2 rounded-full bg-sand-100" role="img" aria-label={marks.map((m) => `${m.label} ${when(m.day)}`).join("; ")}>
            <div className="absolute inset-y-0 rounded-r-full bg-st-red-soft" style={{ left: `${pos(lateDay)}%`, right: 0 }} />
            <div className="absolute inset-y-0 left-0 rounded-l-full bg-terracotta-100" style={{ width: `${pos(0)}%` }} />
            {marks.map((m, i) => (
              <div key={i} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos(m.day)}%` }} aria-hidden="true">
                <span className={cx("block size-4 rounded-full border-[3px] border-white shadow", m.kind === "due" ? "bg-espresso-900" : m.kind === "late" ? "bg-st-red" : "bg-terracotta-500")} />
                <span className={cx("absolute left-1/2 -translate-x-1/2 text-center text-[11px] leading-tight whitespace-nowrap", i % 2 ? "top-6" : "bottom-6")}>
                  <b className="block">{m.label}</b>
                  <span className="text-espresso-500">{m.day === 0 ? "day 0" : m.day > 0 ? `+${m.day} days` : `${m.day} days`}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card aria-labelledby="before-h">
        <CardHeader id="before-h" title="Before and on the due date" sub="Friendly nudges so rent is paid on time" />
        <ul className="flex flex-col gap-3">
          <Row icon={FileText} title="Monthly invoice" channels="Email · SMS / WhatsApp if opted in" on={a.invoice.on} onToggle={(on) => set("invoice", { on })} text="A numbered invoice with this month's rent, any earlier balance and a pay link.">
            <Days label="Invoice: days before the due date" value={a.invoice.daysBefore} min={1} max={30} disabled={!a.invoice.on} onChange={(daysBefore) => set("invoice", { daysBefore })} unit="days before" />
          </Row>
          <Row icon={AlarmClock} title="Upcoming rent reminder" channels="SMS · WhatsApp" on={a.preReminder.on} onToggle={(on) => set("preReminder", { on })} text="A short reminder with the amount and the pay link.">
            <Days label="Reminder: days before the due date" value={a.preReminder.daysBefore} min={1} max={14} disabled={!a.preReminder.on} onChange={(daysBefore) => set("preReminder", { daysBefore })} unit="days before" />
          </Row>
          <Row icon={CalendarDays} title="Due-today reminder" channels="SMS · WhatsApp" on={a.dueDay.on} onToggle={(on) => set("dueDay", { on })} text="Sent on the morning of the due date if the rent is still open." />
          <Row icon={Receipt} title="Rest of a partial payment" channels="SMS · WhatsApp" on={a.balance.on} onToggle={(on) => set("balance", { on })} text="After a tenant pays part of the rent, a reminder for what is left.">
            <Days label="Balance reminder: days after a partial payment" value={a.balance.afterDays} min={1} max={14} disabled={!a.balance.on} onChange={(afterDays) => set("balance", { afterDays })} unit="days after" />
          </Row>
        </ul>
      </Card>

      <Card aria-labelledby="late-h">
        <CardHeader id="late-h" title="When rent is late" sub="Starts the day after the property's grace period ends" />
        <ul className="flex flex-col gap-3">
          <Row icon={BadgeDollarSign} title="Charge the late fee" channels="Added to the balance" on={a.lateFee.on} onToggle={(on) => set("lateFee", { on })} text="Uses each property's late-fee rule (flat or a percent of rent, within state limits)." />
          <Row icon={TriangleAlert} title="Late notice" channels="SMS · WhatsApp · Email" on={a.lateNotice.on} onToggle={(on) => set("lateNotice", { on })} text="Tells the tenant the rent is late, with the fee and the new balance." />
          <Row icon={Repeat} title="Overdue follow-ups" channels="SMS · WhatsApp · last one also by email" on={a.followUps.on} onToggle={(on) => set("followUps", { on })} text="Repeats until paid. After the last one you get an alert to call the tenant.">
            <div className="flex flex-col gap-1.5 sm:items-end">
              <Days label="Days between follow-ups" value={a.followUps.everyDays} min={1} max={14} disabled={!a.followUps.on} onChange={(everyDays) => set("followUps", { everyDays })} unit="days apart" />
              <Days label="Number of follow-ups" value={a.followUps.max} min={1} max={10} disabled={!a.followUps.on} onChange={(max) => set("followUps", { max })} unit="times at most" />
            </div>
          </Row>
        </ul>
      </Card>

      <Card aria-labelledby="lease-h">
        <CardHeader id="lease-h" title="Leases" sub="Alerts to you, so no lease ends by surprise" />
        <ul className="flex flex-col gap-3">
          <Row icon={CalendarClock} title="Renewal reminders" channels="To you · app alert and email" on={a.renewal.on} onToggle={(on) => set("renewal", { on })} text="Two alerts before a lease ends, to send a renewal offer.">
            <div className="flex flex-col gap-1.5 sm:items-end">
              <Days label="First renewal reminder, days before the lease ends" value={a.renewal.firstDays} min={30} max={180} disabled={!a.renewal.on} onChange={(firstDays) => set("renewal", { firstDays })} unit="days (first)" />
              <Days label="Second renewal reminder, days before the lease ends" value={a.renewal.secondDays} min={14} max={120} disabled={!a.renewal.on} onChange={(secondDays) => set("renewal", { secondDays })} unit="days (second)" />
            </div>
          </Row>
        </ul>
      </Card>

      <SaveBar
        state={state}
        pending={pending}
        dirty={dirty}
        label="Save schedule"
        onDiscard={() => { setA(saved); setState(null); }}
        onSave={() =>
          start(async () => {
            const r = await saveAutomationAction(a);
            if (r.ok) setSaved(a);
            setState(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
          })
        }
      />
    </div>
  );
}

/* ---------- Integrations ---------- */

const ICONS: Record<string, { icon: typeof Mail; color: string }> = {
  anthropic: { icon: Bot, color: "#B54A1F" },
  stripe: { icon: CreditCard, color: "#635BFF" },
  plaid: { icon: Banknote, color: "#111111" },
  twilio: { icon: MessageSquareText, color: "#F22F46" },
  whatsapp: { icon: MessageCircle, color: "#137A4B" },
  sendgrid: { icon: Mail, color: "#1A82E2" },
  quickbooks: { icon: FileText, color: "#2CA01C" },
  google: { icon: CalendarDays, color: "#4285F4" },
};

export function IntegrationsPanel({ apps }: { apps: IntegrationView[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = [...new Set(apps.map((a) => a.group))];
  const connected = apps.filter((a) => a.connected).length;
  return (
    <div className="flex flex-col gap-5">
      <Card>
        <h2 className="font-display text-[17px] font-extrabold">Connected apps</h2>
        <p className="mt-0.5 text-[13px] text-espresso-600">
          {connected} of {apps.length} connected. An app shows <b>Connected</b> only once its real API keys are added on the server
          (Vercel → Project → Settings → Environment Variables, then redeploy). Until then RentFlow runs that part in demo mode.
        </p>
      </Card>
      {groups.map((g) => (
        <section key={g} aria-label={g}>
          <h3 className="mb-2.5 px-1 text-xs font-bold tracking-[0.1em] text-espresso-500 uppercase">{g}</h3>
          <ul className="grid gap-3 md:grid-cols-2">
            {apps.filter((a) => a.group === g).map((app) => {
              const I = ICONS[app.key] ?? { icon: FileText, color: "#5A4B40" };
              return (
                <li key={app.key} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-sand-200 bg-white p-4 shadow-[var(--shadow-card)]">
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: I.color }}><I.icon size={20} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-bold">{app.name}{app.connected ? <Badge tone="green">Connected</Badge> : <Badge tone="gray" dot={false}>Not connected</Badge>}</p>
                      <p className="mt-0.5 text-[13px] text-espresso-600">{app.text}</p>
                      {!app.connected && <p className="mt-1 text-xs text-espresso-500">For now: {app.fallback}</p>}
                    </div>
                  </div>
                  {app.connected ? (
                    <p className="text-xs font-semibold text-st-green">Live: API keys found on the server.</p>
                  ) : open === app.key ? (
                    <div className="rounded-xl bg-sand-100 p-3 text-[13px]">
                      <p className="font-semibold">Add these environment variables, then redeploy:</p>
                      <ul className="mt-1.5 flex flex-col gap-1">{app.missing.map((e) => <li key={e}><code className="rounded bg-white px-1.5 py-0.5 text-xs font-bold">{e}</code></li>)}</ul>
                      <button type="button" onClick={() => setOpen(null)} className="mt-2 text-xs font-semibold text-terracotta-700 underline">Close</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setOpen(app.key)} className={buttonClass("dark", "sm", "self-start")}>Set up</button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* ---------- General ---------- */

const TIMEZONES = [
  { value: "America/New_York", label: "Eastern (New York)" },
  { value: "America/Chicago", label: "Central (Austin, Chicago)" },
  { value: "America/Denver", label: "Mountain (Denver)" },
  { value: "America/Phoenix", label: "Arizona (Phoenix)" },
  { value: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
];
const TIMES = [
  { value: "07:00", label: "7:00 AM" },
  { value: "08:00", label: "8:00 AM" },
  { value: "09:00", label: "9:00 AM" },
  { value: "10:00", label: "10:00 AM" },
  { value: "12:00", label: "12:00 PM" },
  { value: "17:00", label: "5:00 PM" },
  { value: "18:00", label: "6:00 PM" },
];

export function GeneralForm({ initial }: { initial: GeneralSettings }) {
  const [saved, setSaved] = useState(initial);
  const [g, setG] = useState(initial);
  const [state, setState] = useState<Note>(null);
  const [pending, start] = useTransition();
  const set = (v: Partial<GeneralSettings>) => { setState(null); setG((p) => ({ ...p, ...v })); };
  const dirty = JSON.stringify(g) !== JSON.stringify(saved);
  const label = "mb-1.5 block text-sm font-bold";
  return (
    <div className="flex flex-col gap-5">
      <Card aria-labelledby="biz-h">
        <CardHeader id="biz-h" title="Business" sub="Shown on invoices, receipts and agreements" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label htmlFor="g-company" className={label}>Business name</label><input id="g-company" className={inputClass} value={g.company} onChange={(e) => set({ company: e.target.value })} /></div>
          <div><label htmlFor="g-email" className={label}>Reply-to email</label><input id="g-email" type="email" className={inputClass} value={g.replyEmail} onChange={(e) => set({ replyEmail: e.target.value })} /></div>
          <div><label htmlFor="g-phone" className={label}>Phone for tenants</label><input id="g-phone" className={inputClass} value={g.phone} onChange={(e) => set({ phone: e.target.value })} /></div>
        </div>
      </Card>
      <Card aria-labelledby="gmsg-h">
        <CardHeader id="gmsg-h" title="Messages" sub="When tenants hear from you" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label} id="g-tz">Time zone</span><Select aria-labelledby="g-tz" value={g.timezone} onChange={(timezone) => set({ timezone })} options={TIMEZONES} /></div>
          <div><span className={label} id="g-time">Send reminders at</span><Select aria-labelledby="g-time" value={g.sendTime} onChange={(sendTime) => set({ sendTime })} options={TIMES} /></div>
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-sand-200 p-4 sm:col-span-2">
            <div><p className="font-bold">Quiet weekends</p><p className="text-[13px] text-espresso-600">Hold reminders on Saturday and Sunday. Late fees still follow the lease.</p></div>
            <Toggle on={g.quietWeekends} onChange={(quietWeekends) => set({ quietWeekends })} label="Quiet weekends" />
          </div>
        </div>
      </Card>
      <Card aria-labelledby="gdef-h">
        <CardHeader id="gdef-h" title="New agreement defaults" sub="Pre-filled when you create an agreement; you can change them each time" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="g-due" className={label}>Rent due on day of the month</label><input id="g-due" type="number" min={1} max={28} className={inputClass} value={g.defaultDueDay} onChange={(e) => set({ defaultDueDay: Number(e.target.value) })} /></div>
          <div><label htmlFor="g-grace" className={label}>Grace period (days)</label><input id="g-grace" type="number" min={0} max={15} className={inputClass} value={g.defaultGraceDays} onChange={(e) => set({ defaultGraceDays: Number(e.target.value) })} /></div>
        </div>
      </Card>
      <SaveBar
        state={state}
        pending={pending}
        dirty={dirty}
        label="Save settings"
        onDiscard={() => { setG(saved); setState(null); }}
        onSave={() =>
          start(async () => {
            const r = await saveGeneralAction(g);
            if (r.ok) setSaved(g);
            setState(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
          })
        }
      />
    </div>
  );
}
