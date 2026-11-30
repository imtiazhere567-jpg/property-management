"use client";

import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, Building, Check, ChevronRight, CreditCard, FileText, Home, Landmark, Lock, Receipt, Wallet } from "lucide-react";
import { NoticeScreen, RenewalScreen } from "./phone-renewal";
import { BillsScreen, InvoiceScreen } from "./phone-bills";
import { MoveOutScreen, PremisesDetails } from "./phone-moveout";
import type { PhoneData } from "@/lib/server/phone-data";
import { payChargeAction, signAgreementAction } from "@/app/phone/actions";
import { cx } from "@/components/ui";
import { addDays, formatDate, formatLongDate, formatShortDate, formatTime, formatWeekday, money, relativeDue } from "@/lib/format";
import { STATUS_LABEL, type RentStatus } from "@/lib/rent-status";
import { AppIcon } from "./phone-shell";

export type Nav = {
  app: "home" | "messages" | "whatsapp" | "mail" | "alerts" | "renter";
  screen?: { name: "pay" | "sign" | "receipt" | "lease" | "receipts" | "mail" | "renewal" | "notice" | "invoice" | "moveout"; id?: string };
};
type Msg = PhoneData["messages"][number];

const statusPill: Record<RentStatus, string> = {
  paid: "bg-st-green-soft text-st-green",
  partial: "bg-st-amber-soft text-st-amber",
  overdue: "bg-st-red-soft text-st-red",
  due: "bg-st-blue-soft text-st-blue",
  upcoming: "bg-sand-100 text-espresso-600",
};
function Pill({ status }: { status: RentStatus }) {
  return <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-bold", statusPill[status])}>{STATUS_LABEL[status]}</span>;
}

/** Message text with the rentflow.app link made tappable. */
function LinkedText({ m, openLink, className }: { m: Msg; openLink: (l: string) => void; className?: string }) {
  const parts = m.body.split(/(rentflow\.app\/[A-Za-z0-9/_-]+)/);
  return (
    <span className={className}>
      {parts.map((part, i) =>
        /^rentflow\.app\//.test(part) && m.link ? (
          <button key={i} type="button" onClick={() => openLink(m.link!)} className="font-semibold text-[#1F5FBF] underline underline-offset-2">
            {part}
          </button>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </span>
  );
}

function dayLabel(iso: string, today: string) {
  const d = iso.slice(0, 10);
  if (d === today) return "Today";
  if (d === addDays(today, -1)) return "Yesterday";
  return `${formatWeekday(d).slice(0, 3)}, ${formatShortDate(d)}`;
}

function AppHeader({ title, back, sub, tone = "light", right }: { title: string; back: () => void; sub?: string; tone?: "light" | "green"; right?: React.ReactNode }) {
  return (
    <div className={cx("flex h-14 shrink-0 items-center gap-2 border-b px-2", tone === "green" ? "border-transparent bg-[#1F5C4A] text-white" : "border-sand-200 bg-white")}>
      <button type="button" onClick={back} aria-label="Back" className="grid size-11 place-items-center rounded-full">
        <ArrowLeft size={20} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold">{title}</p>
        {sub && <p className={cx("truncate text-[11.5px]", tone === "green" ? "text-white/75" : "text-espresso-500")}>{sub}</p>}
      </div>
      {right}
    </div>
  );
}

/* ================= Home screen ================= */
export function HomeScreen({ data, unread, open, openLink }: { data: PhoneData; unread: Record<string, number>; open: (app: Nav["app"]) => void; openLink: (l: string) => void }) {
  const tenant = data.user.role === "tenant";
  const open_ = data.renter?.charges.filter((c) => c.balance > 0) ?? [];
  const dueNow = open_.filter((c) => c.dueDate <= addDays(data.demoDate, 10));
  const total = dueNow.reduce((s, c) => s + c.balance, 0);
  const pendingSign = data.renter?.leases.find((l) => l.status === "sent");
  const apps: { app: Nav["app"]; label: string; icon: "renter" | "sms" | "whatsapp" | "email" | "app"; badge: number }[] = [
    tenant
      ? { app: "renter", label: "Renter", icon: "renter", badge: (pendingSign ? 1 : 0) + (dueNow.some((c) => c.status === "overdue") ? 1 : 0) }
      : { app: "alerts", label: "RentFlow", icon: "app", badge: unread.app },
    { app: "messages", label: "Messages", icon: "sms", badge: unread.sms },
    { app: "whatsapp", label: "WhatsApp", icon: "whatsapp", badge: unread.whatsapp },
    { app: "mail", label: "Mail", icon: "email", badge: unread.email },
  ];
  return (
    <div className="flex h-full flex-col bg-espresso-800 px-5 pt-6 pb-4 text-white">
      <p className="text-sm font-semibold text-sand-300">{formatWeekday(data.demoDate)}</p>
      <p className="font-display text-[34px] leading-tight font-extrabold">{formatLongDate(data.demoDate)}</p>
      <p className="mt-0.5 text-xs text-sand-300">Demo date · {data.user.name}{data.user.company ? ` · ${data.user.company}` : ""}</p>

      {tenant && (
        <div className="mt-6 flex flex-col gap-2.5">
          {pendingSign && (
            <button type="button" onClick={() => openLink(`renter/sign/${pendingSign.id}`)} className="flex items-center gap-3 rounded-[20px] bg-white/10 p-3.5 text-left">
              <AppIcon channel="renter" size={36} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold">Agreement ready to sign</span>
                <span className="block truncate text-xs text-sand-300">{pendingSign.place}</span>
              </span>
              <ChevronRight size={18} className="text-sand-300" />
            </button>
          )}
          {data.renter && data.renter.leases.some((l) => l.status !== "sent") && (
            <button type="button" onClick={() => open("renter")} className="flex items-center gap-3 rounded-[20px] bg-white/10 p-3.5 text-left">
              <AppIcon channel="renter" size={36} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold">{total > 0 ? `${money(total)} to pay` : "You're all paid up"}</span>
                <span className="block truncate text-xs text-sand-300">
                  {dueNow[0] ? `${dueNow[0].description.split(" · ")[0]} · ${relativeDue(dueNow[0].dueDate, data.demoDate)}` : "Next reminder comes before the due date"}
                </span>
              </span>
              <ChevronRight size={18} className="text-sand-300" />
            </button>
          )}
        </div>
      )}

      <div className="mt-auto grid grid-cols-4 gap-y-5 pb-3">
        {apps.map((a) => (
          <button key={a.app} type="button" onClick={() => open(a.app)} className="flex flex-col items-center gap-1.5 text-[11px] font-medium">
            <span className="relative">
              <AppIcon channel={a.icon} size={58} />
              {a.badge > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full border-2 border-espresso-800 bg-st-red px-1 text-center text-[11px] leading-4 font-bold">{a.badge}</span>}
            </span>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================= Messages (SMS) ================= */
export function MessagesApp({ data, back, openLink }: { data: PhoneData; back: () => void; openLink: (l: string) => void }) {
  const msgs = data.messages.filter((m) => m.channel === "sms");
  return (
    <div className="flex h-full flex-col bg-white">
      <AppHeader title="RentFlow" sub="Text message · 78414" back={back} />
      <ChatList msgs={msgs} today={data.demoDate} empty="No text messages yet." render={(m) => (
        <div className="max-w-[82%] self-start rounded-[18px] rounded-bl-[6px] bg-[#ECE7E1] px-3.5 py-2.5 text-[14px] leading-snug text-espresso-900">
          <LinkedText m={m} openLink={openLink} />
          <span className="mt-1 block text-right text-[10.5px] text-espresso-500">{formatTime(m.sentAt)}</span>
        </div>
      )} />
      <div className="flex h-14 shrink-0 items-center gap-2 border-t border-sand-200 px-3 text-sm text-espresso-500">
        <span className="flex-1 rounded-full border border-sand-200 px-4 py-2">Text message</span>
      </div>
    </div>
  );
}

function ChatList({ msgs, today, render, empty, bg }: { msgs: Msg[]; today: string; render: (m: Msg) => React.ReactNode; empty: string; bg?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [msgs.length]);
  return (
    <div ref={ref} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-4" style={bg ? { background: bg } : undefined}>
      {msgs.length === 0 && <p className="m-auto text-sm text-espresso-500">{empty}</p>}
      {msgs.map((m, i) => {
        const sep = i === 0 || msgs[i - 1].sentAt.slice(0, 10) !== m.sentAt.slice(0, 10);
        return (
          <Fragment key={m.id}>
            {sep && <p className="my-1 self-center rounded-full bg-white/80 px-3 py-0.5 text-[11px] font-semibold text-espresso-500">{dayLabel(m.sentAt, today)}</p>}
            {render(m)}
          </Fragment>
        );
      })}
    </div>
  );
}

/* ================= WhatsApp ================= */
export function WhatsAppApp({ data, back, openLink }: { data: PhoneData; back: () => void; openLink: (l: string) => void }) {
  const msgs = data.messages.filter((m) => m.channel === "whatsapp");
  return (
    <div className="flex h-full flex-col">
      <AppHeader
        tone="green"
        title="RentFlow"
        sub="Business account"
        back={back}
        right={<span className="mr-2 grid size-9 place-items-center rounded-full bg-white/15"><AppIcon channel="app" size={30} /></span>}
      />
      <ChatList msgs={msgs} today={data.demoDate} bg="#EFE7DD" empty="No WhatsApp messages yet. Tenants who opted in get reminders here." render={(m) => (
        <div className="max-w-[84%] self-start overflow-hidden rounded-[14px] rounded-tl-[4px] bg-white text-[14px] leading-snug shadow-sm">
          <div className="px-3 pt-2 pb-1.5">
            <LinkedText m={m} openLink={openLink} />
            <span className="mt-1 block text-right text-[10.5px] text-espresso-500">{formatTime(m.sentAt)}</span>
          </div>
          {m.link && m.linkLabel && (
            <button type="button" onClick={() => openLink(m.link!)} className="flex w-full items-center justify-center gap-1.5 border-t border-sand-200 py-2.5 text-[14px] font-semibold text-[#1F7A5C]">
              {m.linkLabel}
            </button>
          )}
        </div>
      )} />
      <div className="flex h-14 shrink-0 items-center gap-2 bg-[#EFE7DD] px-3 text-sm text-espresso-500">
        <span className="flex-1 rounded-full bg-white px-4 py-2">Message</span>
      </div>
    </div>
  );
}

/* ================= Mail ================= */
export function MailApp({ data, back, openLink }: { data: PhoneData; back: () => void; openLink: (l: string) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const mails = data.messages.filter((m) => m.channel === "email").slice().reverse();
  const cur = mails.find((m) => m.id === openId);
  if (cur) {
    return (
      <div className="flex h-full flex-col bg-white">
        <AppHeader title="Inbox" back={() => setOpenId(null)} />
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <h2 className="font-display text-xl leading-tight font-extrabold">{cur.subject}</h2>
          <div className="mt-3 flex items-center gap-2.5 border-b border-sand-200 pb-4">
            <AppIcon channel="app" size={36} />
            <div className="text-[13px]">
              <p className="font-bold">RentFlow <span className="font-normal text-espresso-500">&lt;no-reply@rentflow.app&gt;</span></p>
              <p className="text-espresso-500">to {data.user.email} · {formatShortDate(cur.sentAt.slice(0, 10))}, {formatTime(cur.sentAt)}</p>
            </div>
          </div>
          <p className="mt-4 text-[14.5px] leading-relaxed whitespace-pre-line text-espresso-900">{cur.body}</p>
          {cur.link && cur.linkLabel && (
            <button type="button" onClick={() => openLink(cur.link!)} className="mt-5 h-12 w-full rounded-xl bg-terracotta-500 text-[15px] font-bold text-white">
              {cur.linkLabel}
            </button>
          )}
          <p className="mt-8 text-[11.5px] text-espresso-500">You receive this because you rent through RentFlow. This is a demo: no real email was sent.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col bg-white">
      <AppHeader title="Inbox" sub={data.user.email} back={back} />
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {mails.length === 0 && <li className="p-8 text-center text-sm text-espresso-500">No emails yet.</li>}
        {mails.map((m) => (
          <li key={m.id} className="border-b border-sand-200">
            <button type="button" onClick={() => setOpenId(m.id)} className="flex w-full gap-3 px-4 py-3 text-left">
              <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", m.read ? "bg-transparent" : "bg-[#1F5FBF]")} aria-label={m.read ? undefined : "Unread"} />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 text-[13.5px]"><b>RentFlow</b><span className="text-xs text-espresso-500">{formatShortDate(m.sentAt.slice(0, 10))}</span></span>
                <span className="block truncate text-[13.5px] font-semibold">{m.subject}</span>
                <span className="line-clamp-2 text-[12.5px] text-espresso-500">{m.body}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ================= Owner alerts ================= */
export function AlertsApp({ data, back, openLink }: { data: PhoneData; back: () => void; openLink: (l: string) => void }) {
  const alerts = data.messages.filter((m) => m.channel === "app").slice().reverse();
  return (
    <div className="flex h-full flex-col bg-sand-50">
      <AppHeader title="RentFlow Owner" sub="Alerts for your portfolio" back={back} />
      <ul className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        {alerts.length === 0 && <li className="p-8 text-center text-sm text-espresso-500">No alerts yet.</li>}
        {alerts.map((m) => (
          <li key={m.id} className="rounded-2xl border border-sand-200 bg-white p-3.5">
            <p className="text-[13.5px] font-bold">{m.subject}</p>
            <p className="mt-0.5 text-[13px] text-espresso-600">{m.body}</p>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11.5px] text-espresso-500">{dayLabel(m.sentAt, data.demoDate)} · {formatTime(m.sentAt)}</span>
              {m.link && <button type="button" onClick={() => openLink(m.link!)} className="text-[13px] font-bold text-terracotta-700">{m.linkLabel ?? "Open"}</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ================= Renter app ================= */
export function RenterApp({ data, nav, setNav, afterAction }: { data: PhoneData; nav: Nav; setNav: (n: Nav) => void; afterAction: () => Promise<void> }) {
  const r = data.renter;
  if (!r) return null;
  const screen = nav.screen;
  const go = (s?: Nav["screen"]) => setNav({ app: "renter", screen: s });
  const tab = !screen
    ? "home"
    : screen.name === "pay"
      ? "pay"
      : screen.name === "sign" || screen.name === "lease" || screen.name === "renewal" || screen.name === "notice" || screen.name === "moveout"
        ? "lease"
        : "receipts";

  let body: React.ReactNode;
  if (screen?.name === "moveout") body = <MoveOutScreen key={screen.id ?? "moveout"} data={data} id={screen.id} back={() => go()} afterAction={afterAction} openInvoice={(id) => go({ name: "invoice", id })} />;
  else if (screen?.name === "renewal") body = <RenewalScreen key={screen.id ?? "renewal"} data={data} offerId={screen.id} back={() => go()} afterAction={afterAction} />;
  else if (screen?.name === "notice") body = <NoticeScreen data={data} leaseId={screen.id} back={() => go({ name: "lease" })} afterAction={afterAction} />;
  else if (screen?.name === "pay") body = <PayScreen key={screen.id ?? "pay"} data={data} chargeId={screen.id} go={go} afterAction={afterAction} />;
  else if (screen?.name === "sign") body = <SignScreen key={screen.id} data={data} leaseId={screen.id!} go={go} afterAction={afterAction} />;
  else if (screen?.name === "lease") body = <LeaseScreen data={data} leaseId={screen.id} go={go} />;
  else if (screen?.name === "receipt") body = <ReceiptScreen data={data} paymentId={screen.id!} go={go} />;
  else if (screen?.name === "receipts") body = <BillsScreen data={data} openInvoice={(id) => go({ name: "invoice", id })} openReceipt={(id) => go({ name: "receipt", id })} />;
  else if (screen?.name === "invoice") body = <InvoiceScreen data={data} id={screen.id!} back={() => go({ name: "receipts" })} pay={(id) => go({ name: "pay", id })} />;
  else body = <RenterHome data={data} go={go} />;

  const tabs = [
    { id: "home", label: "Home", icon: Home, to: undefined },
    { id: "pay", label: "Pay", icon: Wallet, to: { name: "pay" as const } },
    { id: "lease", label: "Lease", icon: FileText, to: { name: "lease" as const } },
    { id: "receipts", label: "Bills", icon: Receipt, to: { name: "receipts" as const } },
  ];
  return (
    <div className="flex h-full flex-col bg-sand-50">
      <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
      <nav aria-label="Renter app" className="grid shrink-0 grid-cols-4 border-t border-sand-200 bg-white">
        {tabs.map((t) => (
          <button key={t.id} type="button" onClick={() => go(t.to)} aria-current={tab === t.id ? "page" : undefined} className={cx("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", tab === t.id ? "text-terracotta-500" : "text-espresso-500")}>
            <t.icon size={20} aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function RenterTop({ title, sub, back }: { title: string; sub?: string; back?: () => void }) {
  return (
    <div className="flex items-center gap-1 bg-white px-2 pt-2 pb-3">
      {back ? (
        <button type="button" onClick={back} aria-label="Back" className="grid size-11 place-items-center rounded-full"><ArrowLeft size={20} /></button>
      ) : (
        <span className="w-3" />
      )}
      <div className="min-w-0">
        <h2 className="truncate font-display text-[20px] font-extrabold">{title}</h2>
        {sub && <p className="truncate text-xs text-espresso-500">{sub}</p>}
      </div>
    </div>
  );
}

function RenterHome({ data, go }: { data: PhoneData; go: (s?: Nav["screen"]) => void }) {
  const r = data.renter!;
  const first = data.user.name.split(" ")[0];
  const pending = r.leases.find((l) => l.status === "sent");
  const active = r.leases.find((l) => l.status === "active" || l.status === "ending");
  const openCharges = r.charges.filter((c) => c.balance > 0 && c.dueDate <= addDays(data.demoDate, 10));
  const total = openCharges.reduce((s, c) => s + c.balance, 0);
  const next = openCharges[0];
  const history = r.charges.filter((c) => c.type === "rent").slice(-4).reverse();
  const offer = r.offers.find((o) => o.status === "sent");
  const check = r.reports.find((x) => x.status === "sent");
  return (
    <div className="flex flex-col gap-3.5 pb-5">
      <div className="bg-white px-5 pt-4 pb-4">
        <p className="text-sm text-espresso-500">Hi {first}</p>
        <h2 className="font-display text-[24px] leading-tight font-extrabold">{active?.place ?? pending?.place ?? r.leases[0]?.place ?? "Your rental"}</h2>
      </div>
      {check && (
        <div className="mx-4 rounded-[20px] border border-terracotta-100 bg-terracotta-50 p-4">
          <p className="text-xs font-bold tracking-wide text-terracotta-700 uppercase">Move-out check</p>
          <p className="mt-1 font-display text-[17px] font-extrabold">{check.totalCents > 0 ? `${money(check.totalCents)} in damage found` : "No damage found"}</p>
          <p className="mt-0.5 text-[13px] text-espresso-600">Before and after photos for each room. Review and approve.</p>
          <button type="button" onClick={() => go({ name: "moveout", id: check.id })} className="mt-3 h-12 w-full rounded-xl bg-terracotta-500 font-bold text-white">Review move-out check</button>
        </div>
      )}
      {offer && (
        <div className="mx-4 rounded-[20px] border border-terracotta-100 bg-terracotta-50 p-4">
          <p className="text-xs font-bold tracking-wide text-terracotta-700 uppercase">Renewal offer</p>
          <p className="mt-1 font-display text-[17px] font-extrabold">Stay another {offer.months} months?</p>
          <p className="mt-0.5 text-[13px] text-espresso-600">Lease ends {formatShortDate(offer.currentEndDate)} · new rent {money(offer.newRentCents)}/month</p>
          <button type="button" onClick={() => go({ name: "renewal", id: offer.id })} className="mt-3 h-12 w-full rounded-xl bg-terracotta-500 font-bold text-white">See offer</button>
        </div>
      )}
      {active?.status === "ending" && active.moveOutDate && (
        <p className="mx-4 rounded-2xl bg-st-amber-soft px-4 py-3 text-[13px] text-st-amber">You&apos;re moving out on <b>{formatDate(active.moveOutDate)}</b>.</p>
      )}
      {pending && (
        <div className="mx-4 rounded-[20px] border border-terracotta-100 bg-terracotta-50 p-4">
          <p className="text-xs font-bold tracking-wide text-terracotta-700 uppercase">Action needed</p>
          <p className="mt-1 font-display text-[17px] font-extrabold">Sign your rental agreement</p>
          <p className="mt-0.5 text-[13px] text-espresso-600">{pending.place} · {money(pending.rentCents)}/month from {formatShortDate(pending.startDate)}</p>
          <button type="button" onClick={() => go({ name: "sign", id: pending.id })} className="mt-3 h-12 w-full rounded-xl bg-terracotta-500 font-bold text-white">Review &amp; sign</button>
        </div>
      )}
      {active && (
        <div className="mx-4 rounded-[20px] bg-espresso-800 p-5 text-white">
          <p className="text-xs text-sand-300">{total > 0 && next ? `${next.description.split(" · ")[0]} · ${relativeDue(next.dueDate, data.demoDate)}` : "Balance"}</p>
          <p className="mt-1 mb-4 font-display text-[36px] leading-none font-extrabold tracking-[-0.03em]">{money(total)}</p>
          {total > 0 && next ? (
            <button type="button" onClick={() => go({ name: "pay", id: next.id })} className="h-12 w-full rounded-xl bg-terracotta-500 font-bold text-white">Pay now</button>
          ) : (
            <p className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-3 text-sm"><Check size={16} aria-hidden="true" /> You&apos;re all paid up. Thank you!</p>
          )}
        </div>
      )}
      {openCharges.length > 0 && (
        <div className="mx-4 rounded-2xl border border-sand-200 bg-white px-4">
          <p className="pt-3 pb-1 text-xs font-bold tracking-wide text-espresso-500 uppercase">To pay</p>
          {openCharges.map((c) => (
            <button key={c.id} type="button" onClick={() => go({ name: "pay", id: c.id })} className="flex w-full items-center justify-between gap-2 border-t border-sand-200 py-3 text-left first-of-type:border-0">
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">{c.description.split(" · ")[0]}</span>
                <span className="text-xs text-espresso-500">{relativeDue(c.dueDate, data.demoDate)}{c.paidCents > 0 ? ` · ${money(c.paidCents)} paid` : ""}</span>
              </span>
              <span className="flex items-center gap-2"><b className="text-[14px]">{money(c.balance)}</b><Pill status={c.status} /></span>
            </button>
          ))}
        </div>
      )}
      {active && (
        <div className="mx-4 rounded-2xl border border-sand-200 bg-white px-4">
          <p className="pt-3 pb-1 text-xs font-bold tracking-wide text-espresso-500 uppercase">Recent rent</p>
          {history.map((c) => (
            <div key={c.id} className="flex items-center justify-between border-t border-sand-200 py-3 text-[14px] first-of-type:border-0">
              <span>{c.description.split(" · ")[0]}</span>
              <Pill status={c.status} />
            </div>
          ))}
        </div>
      )}
      {active && (
        <button type="button" onClick={() => go({ name: "lease", id: active.id })} className="mx-4 flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4 text-left">
          <span className="grid size-10 place-items-center rounded-xl bg-terracotta-100 text-terracotta-700"><Building size={20} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold">Your lease</span>
            <span className="block text-xs text-espresso-500">{money(active.rentCents)}/month · ends {formatDate(active.endDate)}</span>
          </span>
          <ChevronRight size={18} className="text-espresso-500" />
        </button>
      )}
    </div>
  );
}

function PayScreen({ data, chargeId, go, afterAction }: { data: PhoneData; chargeId?: string; go: (s?: Nav["screen"]) => void; afterAction: () => Promise<void> }) {
  const r = data.renter!;
  const open = r.charges.filter((c) => c.balance > 0);
  const charge = r.charges.find((c) => c.id === chargeId) ?? open[0];
  const [mode, setMode] = useState<"full" | "other">("full");
  const [other, setOther] = useState("");
  const [method, setMethod] = useState<"card" | "ach">("card");
  const [pending, start] = useTransition();
  const [done, setDone] = useState<{ receiptNo: string; amount: number; remaining: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (done) {
    const nextOpen = r.charges.find((c) => c.balance > 0 && c.id !== charge?.id);
    return (
      <div className="flex flex-col items-center px-6 pt-14 pb-6 text-center">
        <span className="grid size-20 place-items-center rounded-full bg-st-green-soft text-st-green"><Check size={40} aria-hidden="true" /></span>
        <h2 className="mt-5 font-display text-[26px] font-extrabold">Payment received</h2>
        <p className="mt-1 text-espresso-600">{money(done.amount)} · receipt {done.receiptNo}</p>
        <p className="mt-1 text-sm text-espresso-500">A receipt was sent to your email and phone. Remaining balance: {money(done.remaining)}.</p>
        <div className="mt-8 flex w-full flex-col gap-2.5">
          {nextOpen && <button type="button" onClick={() => go({ name: "pay", id: nextOpen.id })} className="h-12 rounded-xl bg-terracotta-500 font-bold text-white">Pay {nextOpen.description.split(" · ")[0].toLowerCase()} ({money(nextOpen.balance)})</button>}
          <button type="button" onClick={() => go()} className="h-12 rounded-xl border border-sand-200 bg-white font-bold">Done</button>
        </div>
      </div>
    );
  }
  if (!charge) {
    return (
      <>
        <RenterTop title="Pay" back={() => go()} />
        <div className="flex flex-col items-center px-6 pt-12 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-st-green-soft text-st-green"><Check size={30} aria-hidden="true" /></span>
          <p className="mt-4 font-display text-xl font-extrabold">Nothing to pay right now</p>
          <p className="mt-1 text-sm text-espresso-500">We&apos;ll text you a reminder with a pay link before your next due date.</p>
        </div>
      </>
    );
  }
  if (charge.balance <= 0) {
    return (
      <>
        <RenterTop title="Pay" back={() => go()} />
        <div className="px-6 pt-10 text-center">
          <p className="font-display text-xl font-extrabold">This charge is already paid</p>
          <p className="mt-1 text-sm text-espresso-500">{charge.description.split(" · ")[0]} · {money(charge.amountCents)}</p>
          <button type="button" onClick={() => go()} className="mt-6 h-12 w-full rounded-xl border border-sand-200 bg-white font-bold">Back to home</button>
        </div>
      </>
    );
  }
  const amount = mode === "full" ? charge.balance : Math.round(parseFloat(other || "0") * 100);
  const valid = Number.isFinite(amount) && amount > 0 && amount <= charge.balance;
  const pay = () =>
    start(async () => {
      setError(null);
      await new Promise((res) => setTimeout(res, 900)); // a moment of "processing"
      const res = await payChargeAction(data.user.id, charge.id, amount, method);
      if (!res.ok) setError(res.error);
      else {
        setDone({ receiptNo: res.receiptNo!, amount: res.amount!, remaining: res.remaining! });
        await afterAction();
      }
    });

  return (
    <>
      <RenterTop title="Pay rent" sub={charge.place} back={() => go()} />
      <div className="flex flex-col gap-4 px-4 pt-1 pb-6">
        <div className="rounded-2xl border border-sand-200 bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[14px] font-bold">{charge.description.split(" · ")[0]}</p>
              <p className="text-xs text-espresso-500">Due {formatDate(charge.dueDate)} · {relativeDue(charge.dueDate, data.demoDate)}</p>
            </div>
            <Pill status={charge.status} />
          </div>
          <div className="mt-3 flex justify-between border-t border-sand-200 pt-3 text-sm"><span className="text-espresso-500">Balance</span><b>{money(charge.balance)}</b></div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-xs font-bold tracking-wide text-espresso-500 uppercase">Amount</legend>
          <label className={cx("flex h-12 items-center gap-3 rounded-xl border bg-white px-3.5", mode === "full" ? "border-terracotta-500" : "border-sand-200")}>
            <input type="radio" name="amt" checked={mode === "full"} onChange={() => setMode("full")} className="accent-terracotta-500" />
            <span className="flex-1 text-[14px] font-semibold">Full balance</span>
            <b>{money(charge.balance)}</b>
          </label>
          <label className={cx("flex h-12 items-center gap-3 rounded-xl border bg-white px-3.5", mode === "other" ? "border-terracotta-500" : "border-sand-200")}>
            <input type="radio" name="amt" checked={mode === "other"} onChange={() => setMode("other")} className="accent-terracotta-500" />
            <span className="flex-1 text-[14px] font-semibold">Other amount</span>
            <span className="flex items-center gap-1 text-[14px]">$
              <input aria-label="Other amount in dollars" inputMode="decimal" value={other} onFocus={() => setMode("other")} onChange={(e) => setOther(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" className="w-20 rounded-md border border-sand-200 px-2 py-1 text-right" />
            </span>
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-xs font-bold tracking-wide text-espresso-500 uppercase">Pay with</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["card", "ach"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m} className={cx("flex h-12 items-center justify-center gap-2 rounded-xl border bg-white text-[14px] font-semibold", method === m ? "border-terracotta-500 text-terracotta-700" : "border-sand-200")}>
                {m === "card" ? <CreditCard size={18} aria-hidden="true" /> : <Landmark size={18} aria-hidden="true" />}
                {m === "card" ? "Card" : "Bank (ACH)"}
              </button>
            ))}
          </div>
          {method === "card" ? (
            <div className="rounded-2xl border border-sand-200 bg-white p-3.5 text-[14px]">
              <p className="text-xs text-espresso-500">Card number</p>
              <p className="font-semibold tracking-wider tabular-nums">4242 4242 4242 4242</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div><p className="text-xs text-espresso-500">Expiry</p><p className="font-semibold">12 / 29</p></div>
                <div><p className="text-xs text-espresso-500">CVC</p><p className="font-semibold">123</p></div>
                <div><p className="text-xs text-espresso-500">ZIP</p><p className="font-semibold">78701</p></div>
              </div>
              <p className="mt-2 text-[11.5px] text-espresso-500">Test card for the demo. No real money moves.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-sand-200 bg-white p-3.5 text-[14px]">
              <p className="font-semibold">Everyday Checking •••• 6789</p>
              <p className="text-xs text-espresso-500">Demo bank account · ACH usually clears in 1–3 business days</p>
            </div>
          )}
        </fieldset>

        {error && <p role="alert" className="rounded-xl bg-st-red-soft px-3 py-2 text-sm text-st-red">{error}</p>}
        <button type="button" disabled={!valid || pending} onClick={pay} className="flex h-[52px] items-center justify-center gap-2 rounded-xl bg-terracotta-500 text-[16px] font-bold text-white disabled:opacity-50">
          <Lock size={16} aria-hidden="true" />
          {pending ? "Processing…" : `Pay ${valid ? money(amount) : ""}`}
        </button>
        {mode === "other" && !valid && other !== "" && <p className="text-center text-xs text-st-red">Enter up to {money(charge.balance)}.</p>}
      </div>
    </>
  );
}

export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width, y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height };
  };
  return (
    <div>
      <canvas
        ref={ref}
        width={640}
        height={220}
        aria-label="Draw your signature"
        className="h-[110px] w-full touch-none rounded-xl border border-dashed border-sand-300 bg-white"
        onPointerDown={(e) => {
          const ctx = e.currentTarget.getContext("2d")!;
          const p = pos(e);
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.strokeStyle = "#231A14";
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext("2d")!;
          const p = pos(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          dirty.current = true;
        }}
        onPointerUp={(e) => {
          drawing.current = false;
          if (dirty.current) onChange(e.currentTarget.toDataURL("image/png"));
        }}
      />
      <div className="mt-1 flex justify-between text-xs text-espresso-500">
        <span>Draw with your finger or mouse</span>
        <button
          type="button"
          className="font-semibold text-terracotta-700"
          onClick={() => {
            const c = ref.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            dirty.current = false;
            onChange(null);
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}

function SignScreen({ data, leaseId, go, afterAction }: { data: PhoneData; leaseId: string; go: (s?: Nav["screen"]) => void; afterAction: () => Promise<void> }) {
  const lease = data.renter!.leases.find((l) => l.id === leaseId);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [sig, setSig] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!lease) return <><RenterTop title="Agreement" back={() => go()} /><p className="p-6 text-sm text-espresso-500">This agreement link is no longer valid.</p></>;
  if (done || lease.status !== "sent") {
    return (
      <div className="flex flex-col items-center px-6 pt-14 pb-6 text-center">
        <span className="grid size-20 place-items-center rounded-full bg-st-green-soft text-st-green"><Check size={40} aria-hidden="true" /></span>
        <h2 className="mt-5 font-display text-[26px] font-extrabold">Agreement signed</h2>
        <p className="mt-1 text-espresso-600">{lease.place}</p>
        <p className="mt-1 text-sm text-espresso-500">Your landlord has been notified and your signed copy is in your email. Welcome home!</p>
        <div className="mt-8 flex w-full flex-col gap-2.5">
          <button type="button" onClick={() => go({ name: "lease", id: lease.id })} className="h-12 rounded-xl bg-terracotta-500 font-bold text-white">View signed agreement</button>
          <button type="button" onClick={() => go()} className="h-12 rounded-xl border border-sand-200 bg-white font-bold">Done</button>
        </div>
      </div>
    );
  }
  const canSign = name.trim().length >= 3 && agree && !pending;
  const sign = () =>
    start(async () => {
      setError(null);
      const res = await signAgreementAction(data.user.id, lease.id, name, sig);
      if (!res.ok) setError(res.error);
      else {
        setDone(true);
        await afterAction();
      }
    });
  return (
    <>
      <RenterTop title="Rental agreement" sub={`From ${lease.ownerName}`} back={() => go()} />
      <div className="flex flex-col gap-4 px-4 pt-1 pb-6">
        <PremisesDetails lease={lease} />
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-espresso-800 p-4 text-white">
          <div><p className="text-xs text-sand-300">Rent</p><p className="font-display text-lg font-extrabold">{money(lease.rentCents)}<span className="text-xs font-medium text-sand-300">/mo</span></p></div>
          <div><p className="text-xs text-sand-300">Deposit</p><p className="font-display text-lg font-extrabold">{money(lease.depositCents)}</p></div>
          <div className="col-span-2"><p className="text-xs text-sand-300">Term</p><p className="text-sm font-semibold">{formatDate(lease.startDate)} – {formatDate(lease.endDate)}</p></div>
          <div className="col-span-2"><p className="text-xs text-sand-300">Premises</p><p className="text-sm font-semibold">{lease.place}</p></div>
        </div>
        <div className="rounded-2xl border border-sand-200 bg-white p-4">
          {lease.sections.map((s) => (
            <div key={s.title} className="mb-3 last:mb-0">
              <p className="text-[13.5px] font-bold">{s.title}</p>
              <p className="text-[13px] leading-relaxed text-espresso-600">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 rounded-2xl border border-sand-200 bg-white p-4">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            Type your full legal name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={data.user.name} autoComplete="name" className="h-12 rounded-xl border border-sand-300 px-3.5 text-[15px] font-normal" />
          </label>
          <div>
            <p className="mb-1.5 text-[13px] font-semibold">Signature <span className="font-normal text-espresso-500">(optional)</span></p>
            <SignaturePad onChange={setSig} />
          </div>
          <label className="flex items-start gap-2.5 text-[13px] text-espresso-600">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 accent-terracotta-500" />
            I have read this agreement and agree to sign it electronically.
          </label>
        </div>
        {error && <p role="alert" className="rounded-xl bg-st-red-soft px-3 py-2 text-sm text-st-red">{error}</p>}
        <button type="button" disabled={!canSign} onClick={sign} className="h-[52px] rounded-xl bg-terracotta-500 text-[16px] font-bold text-white disabled:opacity-50">
          {pending ? "Signing…" : "Sign agreement"}
        </button>
      </div>
    </>
  );
}

function LeaseScreen({ data, leaseId, go }: { data: PhoneData; leaseId?: string; go: (s?: Nav["screen"]) => void }) {
  const leases = data.renter!.leases;
  const lease = leases.find((l) => l.id === leaseId) ?? leases.find((l) => l.status === "sent") ?? leases.find((l) => l.status === "active" || l.status === "ending") ?? leases[0];
  if (!lease) return <><RenterTop title="Lease" /><p className="p-6 text-sm text-espresso-500">No lease yet.</p></>;
  if (lease.status === "sent") return <SignScreen data={data} leaseId={lease.id} go={go} afterAction={async () => {}} />;
  const renewal = leases.find((l) => l.renewedFromId === lease.id && l.status === "upcoming");
  const offer = data.renter!.offers.find((o) => o.leaseId === lease.id && (o.status === "sent" || o.status === "discuss"));
  return (
    <>
      <RenterTop title={lease.status === "upcoming" ? "Your renewed lease" : "Your lease"} sub={lease.place} />
      <div className="flex flex-col gap-4 px-4 pb-6">
        {renewal && (
          <button type="button" onClick={() => go({ name: "lease", id: renewal.id })} className="flex items-center gap-3 rounded-2xl bg-st-green-soft p-4 text-left text-st-green">
            <Check size={20} aria-hidden="true" />
            <span className="flex-1 text-[13.5px]"><b>Renewed</b> · {money(renewal.rentCents)}/month from {formatDate(renewal.startDate)}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
        {offer && (
          <button type="button" onClick={() => go({ name: "renewal", id: offer.id })} className="flex items-center gap-3 rounded-2xl bg-terracotta-50 p-4 text-left text-terracotta-700">
            <span className="flex-1 text-[13.5px]"><b>Renewal offer waiting</b> · {money(offer.newRentCents)}/month</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
        {data.renter!.reports.filter((x) => x.status !== "sent").map((x) => (
          <button key={x.id} type="button" onClick={() => go({ name: "moveout", id: x.id })} className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4 text-left">
            <span className="flex-1 text-[13.5px]"><b>Move-out check #{x.number}</b> · {x.place} · {money(x.totalCents)}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ))}
        {lease.status === "ending" && (
          <p className="rounded-2xl bg-st-amber-soft px-4 py-3 text-[13px] text-st-amber">Moving out on <b>{formatDate(lease.moveOutDate ?? lease.endDate)}</b>.</p>
        )}
        <PremisesDetails lease={lease} />
        <div className="rounded-2xl border border-sand-200 bg-white p-4 text-[14px]">
          {[
            ["Rent", `${money(lease.rentCents)} / month, due day ${lease.dueDay}`],
            ["Deposit", money(lease.depositCents)],
            ["Term", `${formatDate(lease.startDate)} – ${formatDate(lease.endDate)}`],
            ["Grace period", `${lease.graceDays} days`],
            ["Landlord", lease.ownerName],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-sand-200 py-2 last:border-0"><span className="text-espresso-500">{k}</span><b className="text-right">{v}</b></div>
          ))}
        </div>
        <div className="rounded-2xl border border-sand-200 bg-white p-4">
          {lease.sections.map((s) => (
            <div key={s.title} className="mb-3 last:mb-0">
              <p className="text-[13.5px] font-bold">{s.title}</p>
              <p className="text-[13px] leading-relaxed text-espresso-600">{s.body}</p>
            </div>
          ))}
          <div className="mt-4 border-t border-sand-200 pt-3">
            <p className="text-xs text-espresso-500">Signed electronically by</p>
            {lease.signatureImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={lease.signatureImage} alt={`Signature of ${lease.signatureName}`} className="h-16 w-auto" />
            ) : (
              <p className="font-display text-2xl italic">{lease.signatureName}</p>
            )}
            <p className="text-xs text-espresso-500">{lease.signatureName}{lease.signedAt ? ` · ${formatDate(lease.signedAt.slice(0, 10))}` : ""}</p>
          </div>
        </div>
        {lease.status === "active" && !renewal && (
          <button type="button" onClick={() => go({ name: "notice", id: lease.id })} className="h-12 rounded-xl border border-sand-300 bg-white text-[14px] font-bold text-espresso-600">
            Moving out? Give notice
          </button>
        )}
      </div>
    </>
  );
}

function ReceiptScreen({ data, paymentId, go }: { data: PhoneData; paymentId: string; go: (s?: Nav["screen"]) => void }) {
  const p = data.renter!.payments.find((x) => x.id === paymentId);
  if (!p) return <><RenterTop title="Receipt" back={() => go({ name: "receipts" })} /><p className="p-6 text-sm text-espresso-500">Receipt not found.</p></>;
  const methodLabel = { card: "Card · Visa •••• 4242", ach: "Bank transfer (ACH)", cash: "Cash", check: "Check", deposit: "Security deposit" }[p.method];
  return (
    <>
      <RenterTop title="Receipt" sub={p.receiptNo} back={() => go({ name: "receipts" })} />
      <div className="mx-4 mb-6 rounded-2xl border border-sand-200 bg-white p-5">
        <div className="flex items-center gap-2.5 border-b border-dashed border-sand-300 pb-4">
          <span className="grid size-10 place-items-center rounded-xl bg-st-green-soft text-st-green"><Check size={20} aria-hidden="true" /></span>
          <div>
            <p className="font-display text-[26px] leading-none font-extrabold">{money(p.amountCents)}</p>
            <p className="text-xs text-espresso-500">Paid {formatDate(p.paidOn)}</p>
          </div>
        </div>
        {[
          ["For", p.description.split(" · ")[0]],
          ["Property", p.place],
          ["Method", methodLabel],
          ["Receipt no.", p.receiptNo],
          ["Tenant", data.user.company ?? data.user.name],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-sand-200 py-2.5 text-[13.5px] last:border-0"><span className="text-espresso-500">{k}</span><b className="text-right">{v}</b></div>
        ))}
        <p className="mt-3 text-[11.5px] text-espresso-500">Keep this receipt for your records. A copy was emailed to {data.user.email}.</p>
      </div>
    </>
  );
}
