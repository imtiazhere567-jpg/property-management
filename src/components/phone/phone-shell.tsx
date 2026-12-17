"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Info } from "lucide-react";
import { Select, type SelectOption } from "@/components/select";
import type { Channel } from "@/db/schema";
import type { PhoneData } from "@/lib/server/phone-data";
import { markReadAction } from "@/app/phone/actions";
import { Avatar, Logo, cx } from "@/components/ui";
import { formatTime } from "@/lib/format";
import { AlertsApp, HomeScreen, MailApp, MessagesApp, RenterApp, WhatsAppApp, type Nav } from "./phone-apps";

export type Person = { id: string; name: string; company: string | null; role: string; featured: boolean; avatarColor: string; phone: string; place: string | null };

const CHANNEL_APP: Record<Channel, Nav["app"]> = { sms: "messages", whatsapp: "whatsapp", email: "mail", app: "alerts" };
const APP_CHANNELS: Partial<Record<Nav["app"], Channel[]>> = { messages: ["sms"], whatsapp: ["whatsapp"], mail: ["email"], alerts: ["app"] };

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + i * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.12 + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.12);
      o.stop(ctx.currentTime + i * 0.12 + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* sound is optional */
  }
}

/** Turns a message deep link into a place inside the phone. */
export function navForLink(link: string): Nav | null {
  const [scope, screen, id] = link.split("/");
  if (scope !== "renter") return null;
  if (screen === "moveout") return { app: "renter", screen: { name: "moveout", id } };
  if (screen === "renewal") return { app: "renter", screen: { name: "renewal", id } };
  if (screen === "invoice") return { app: "renter", screen: { name: "invoice", id } };
  if (screen === "pay") return { app: "renter", screen: { name: "pay", id } };
  if (screen === "sign") return { app: "renter", screen: { name: "sign", id } };
  if (screen === "receipt") return { app: "renter", screen: { name: "receipt", id } };
  if (screen === "lease") return { app: "renter", screen: { name: "lease", id } };
  return { app: "renter" };
}

export function PhoneShell({ people, initial, embedded }: { people: Person[]; initial: PhoneData; embedded?: boolean }) {
  const [data, setData] = useState<PhoneData>(initial);
  const [nav, setNav] = useState<Nav>({ app: "home" });
  const [banner, setBanner] = useState<PhoneData["messages"][number] | null>(null);
  const [scale, setScale] = useState(1);
  const known = useRef(new Set(initial.messages.map((m) => m.id)));
  const seenVersion = useRef(initial.version);
  const userId = data.user.id;

  /** Re-reads this phone's data. Polls only a tiny version number unless `force` is set. */
  const refresh = useCallback(async (force = true) => {
    try {
      if (!force) {
        const v = (await (await fetch("/api/version", { cache: "no-store" })).json()) as { version: string };
        if (v.version === seenVersion.current) return; // nothing changed anywhere: skip the full load
      }
      const r = await fetch(`/api/phone/${userId}`, { cache: "no-store" });
      if (!r.ok) return;
      const next = (await r.json()) as PhoneData;
      if (next.user.id !== userId) return;
      seenVersion.current = next.version;
      const fresh = next.messages.filter((m) => !known.current.has(m.id));
      fresh.forEach((m) => known.current.add(m.id));
      if (fresh.length) {
        setBanner(fresh[fresh.length - 1]);
        beep();
      }
      setData(next);
    } catch {
      /* try again on the next tick */
    }
  }, [userId]);

  useEffect(() => {
    const id = setInterval(() => !document.hidden && refresh(false), 2000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 4500);
    return () => clearTimeout(t);
  }, [banner]);

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - (embedded ? 24 : 40)) / 868));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [embedded]);

  // Mark a channel as read when its app is open.
  const unread = useMemo(() => {
    const c: Record<string, number> = { sms: 0, whatsapp: 0, email: 0, app: 0 };
    for (const m of data.messages) if (!m.read) c[m.channel] = (c[m.channel] ?? 0) + 1;
    return c;
  }, [data.messages]);
  useEffect(() => {
    const chans = APP_CHANNELS[nav.app];
    if (!chans || !chans.some((ch) => unread[ch] > 0)) return;
    markReadAction(userId, chans).then(() => refresh());
  }, [nav.app, unread, userId, refresh]);

  const switchTo = async (id: string) => {
    const r = await fetch(`/api/phone/${id}`, { cache: "no-store" });
    if (!r.ok) return;
    const next = (await r.json()) as PhoneData;
    known.current = new Set(next.messages.map((m) => m.id));
    seenVersion.current = next.version;
    setData(next);
    setNav({ app: "home" });
    setBanner(null);
    // The data is already loaded above: update the address bar without another server render.
    window.history.replaceState(null, "", `/phone?as=${id}${embedded ? "&embed=1" : ""}`);
  };

  const openLink = (link: string) => {
    if (link.startsWith("/")) {
      window.open(link, embedded ? "_top" : "_blank");
      return;
    }
    const n = navForLink(link);
    if (n) setNav(n);
  };

  const screen = (
    <PhoneScreen
      data={data}
      nav={nav}
      setNav={setNav}
      openLink={openLink}
      unread={unread}
      banner={banner}
      onBanner={() => {
        if (!banner) return;
        setNav({ app: CHANNEL_APP[banner.channel] });
        setBanner(null);
      }}
      afterAction={refresh}
    />
  );

  const me = people.find((p) => p.id === data.user.id);
  const tips = TIPS.filter((t) => t.id === data.user.id);

  if (embedded) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-sand-100 p-0 sm:p-4">
        <div className="w-full max-w-[390px] px-3 pt-3 sm:px-0 sm:pt-0">
          <PersonPicker people={people} current={data.user.id} onPick={switchTo} />
        </div>
        <div className="w-full sm:hidden">{screen}</div>
        <div className="hidden sm:block" style={{ width: 414 * scale, height: 868 * scale }}>
          <div className="origin-top-left rounded-[56px] bg-espresso-900 p-3 shadow-[var(--shadow-phone)]" style={{ width: 414, height: 868, transform: `scale(${scale})` }}>
            <div className="relative h-full w-full overflow-hidden rounded-[44px]">{screen}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sand-100">
      <div className="mx-auto grid min-h-screen max-w-[1080px] grid-cols-1 items-center gap-8 px-0 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-14">
        {/* Control side: whose phone this is */}
        <section aria-label="Choose a tenant" className="flex min-w-0 flex-col gap-5 px-4 pt-5 sm:px-0 lg:py-10">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" aria-label="RentFlow home"><Logo size={30} /></Link>
            <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-terracotta-700 hover:underline">
              <ArrowLeft size={16} aria-hidden="true" /> Owner dashboard
            </Link>
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.14em] text-terracotta-700 uppercase">Tenant phone simulator</p>
            <h1 className="mt-1 font-display text-[32px] leading-tight font-extrabold">See what your tenant sees</h1>
            <p className="mt-2 max-w-[460px] text-[15px] text-espresso-600">
              Every invoice, reminder and receipt RentFlow sends by SMS, WhatsApp or email lands on this phone. Pick a tenant to hold their phone.
            </p>
          </div>

          <div className="rounded-[22px] border border-sand-200 bg-white p-5 shadow-[var(--shadow-card)]">
            <label className="mb-2 block text-sm font-bold" htmlFor="tenant-picker">Tenant</label>
            <PersonPicker id="tenant-picker" people={people} current={data.user.id} onPick={switchTo} />
            {me && (
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-sand-200 pt-4 text-sm">
                <div className="col-span-2"><dt className="text-xs text-espresso-500">Rents</dt><dd className="font-semibold">{me.place ?? "No current lease"}</dd></div>
                <div><dt className="text-xs text-espresso-500">Phone</dt><dd className="font-semibold tabular-nums">{me.phone}</dd></div>
                <div><dt className="text-xs text-espresso-500">Unread</dt><dd className="font-semibold">{Object.values(unread).reduce((a, b) => a + b, 0)} messages</dd></div>
              </dl>
            )}
          </div>

          <div className="rounded-[22px] border border-sand-200 bg-sand-50 p-5 text-sm text-espresso-600">
            <p className="mb-2 flex items-center gap-2 font-bold text-espresso-900"><Info size={16} aria-hidden="true" />Try this</p>
            <ul className="flex list-disc flex-col gap-1.5 pl-4">
              {(tips.length ? tips : TIPS).map((t) => (
                <li key={t.text}>
                  {tips.length ? null : (
                    <button type="button" onClick={() => switchTo(t.id)} className="font-bold text-terracotta-700 hover:underline">{t.name}</button>
                  )}
                  {tips.length ? "" : ": "}
                  {t.text}
                </li>
              ))}
              <li>Keep the <Link className="font-semibold text-terracotta-700 underline" href="/dashboard" target="_blank">owner dashboard</Link> open in another window to watch it update.</li>
            </ul>
          </div>
        </section>

        {/* Phone side */}
        <div className="flex justify-center pb-6 lg:sticky lg:top-0 lg:h-screen lg:items-center lg:pb-0">
          <div className="w-full sm:hidden">{screen}</div>
          <div className="hidden sm:block" style={{ width: 414 * scale, height: 868 * scale }}>
            <div className="origin-top-left rounded-[56px] bg-espresso-900 p-3 shadow-[var(--shadow-phone)]" style={{ width: 414, height: 868, transform: `scale(${scale})` }}>
              <div className="relative h-full w-full overflow-hidden rounded-[44px]">{screen}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const TIPS = [
  { id: "u_john", name: "John", text: "Open the overdue follow-up and pay with the test card." },
  { id: "u_carlos", name: "Carlos", text: "Open WhatsApp and sign the new agreement." },
  { id: "u_maria", name: "Maria", text: "Pay the rest of her partial payment." },
  { id: "u_john", name: "John", text: "Answer the lease renewal offer in the Renter app." },
];

function PersonPicker({ people, current, onPick, id }: { people: Person[]; current: string; onPick: (id: string) => void; id?: string }) {
  const toOption = (p: Person, group: string): SelectOption => ({
    value: p.id,
    label: p.name,
    description: p.place ?? p.company ?? "No current lease",
    group,
    avatar: { name: p.name, color: p.avatarColor },
  });
  return (
    <Select
      id={id}
      aria-label="Whose phone"
      value={current}
      onChange={onPick}
      searchable
      searchPlaceholder="Search tenant, business or unit"
      options={[
        ...people.filter((p) => p.featured).map((p) => toOption(p, "Demo story tenants")),
        ...people.filter((p) => !p.featured && !p.company).map((p) => toOption(p, "Households")),
        ...people.filter((p) => !p.featured && p.company).map((p) => toOption(p, "Businesses")),
      ]}
    />
  );
}

function PhoneScreen({
  data,
  nav,
  setNav,
  openLink,
  unread,
  banner,
  onBanner,
  afterAction,
}: {
  data: PhoneData;
  nav: Nav;
  setNav: (n: Nav) => void;
  openLink: (l: string) => void;
  unread: Record<string, number>;
  banner: PhoneData["messages"][number] | null;
  onBanner: () => void;
  afterAction: () => Promise<void>;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const dark = nav.app === "home";
  const appName: Record<Channel, string> = { sms: "Messages", whatsapp: "WhatsApp", email: "Mail", app: "RentFlow" };

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-sand-50 sm:h-full">
      {/* status bar */}
      <div className={cx("flex h-11 shrink-0 items-center justify-between px-7 text-[13px] font-semibold", dark ? "bg-espresso-800 text-white" : nav.app === "whatsapp" ? "bg-[#1F5C4A] text-white" : "bg-white text-espresso-900")}>
        <span>{now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
        <span className="h-6 w-24 rounded-full bg-espresso-900" aria-hidden="true" />
        <span className="flex items-center gap-1" aria-hidden="true">
          <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor"><rect x="0" y="6" width="3" height="4" rx="1" /><rect x="4.5" y="4" width="3" height="6" rx="1" /><rect x="9" y="2" width="3" height="8" rx="1" /><rect x="13" y="0" width="3" height="10" rx="1" /></svg>
          <svg width="22" height="11" viewBox="0 0 22 11" fill="none"><rect x=".5" y=".5" width="18" height="10" rx="3" stroke="currentColor" /><rect x="2" y="2" width="13" height="7" rx="1.5" fill="currentColor" /><rect x="19.5" y="3.5" width="1.5" height="4" rx=".75" fill="currentColor" /></svg>
        </span>
      </div>

      {/* banner notification */}
      {banner && (
        <button
          type="button"
          onClick={onBanner}
          className="animate-drop absolute top-12 right-2.5 left-2.5 z-30 flex gap-2.5 rounded-[18px] border border-sand-200 bg-white/95 p-3 text-left shadow-[var(--shadow-pop)] backdrop-blur"
          aria-live="polite"
        >
          <AppIcon channel={banner.channel} size={34} />
          <span className="min-w-0">
            <span className="flex items-center justify-between gap-2 text-[12px] font-bold">
              {appName[banner.channel]} · RentFlow
              <span className="font-normal text-espresso-500">now</span>
            </span>
            <span className="line-clamp-3 text-[12.5px] leading-snug text-espresso-600">{banner.subject ? <b className="text-espresso-900">{banner.subject}. </b> : null}{banner.body}</span>
          </span>
        </button>
      )}

      <div className="relative min-h-0 flex-1">
        {nav.app === "home" && <HomeScreen data={data} unread={unread} open={(app) => setNav({ app })} openLink={openLink} />}
        {nav.app === "messages" && <MessagesApp data={data} back={() => setNav({ app: "home" })} openLink={openLink} />}
        {nav.app === "whatsapp" && <WhatsAppApp data={data} back={() => setNav({ app: "home" })} openLink={openLink} />}
        {nav.app === "mail" && <MailApp data={data} back={() => setNav({ app: "home" })} openLink={openLink} />}
        {nav.app === "alerts" && <AlertsApp data={data} back={() => setNav({ app: "home" })} openLink={openLink} />}
        {nav.app === "renter" && <RenterApp data={data} nav={nav} setNav={setNav} afterAction={afterAction} />}
      </div>

      {/* home indicator */}
      <button type="button" onClick={() => setNav({ app: "home" })} aria-label="Go to home screen" className={cx("flex h-7 shrink-0 items-center justify-center", dark ? "bg-espresso-800" : "bg-white")}>
        <span className={cx("h-[5px] w-32 rounded-full", dark ? "bg-white/70" : "bg-espresso-900")} />
      </button>
      <span className="sr-only">{formatTime(now)}</span>
    </div>
  );
}

export function AppIcon({ channel, size = 46 }: { channel: Channel | "renter"; size?: number }) {
  const bg = { sms: "#1F5FBF", whatsapp: "#137A4B", email: "#9A5B00", app: "#B54A1F", renter: "#B54A1F" }[channel];
  const s = size * 0.46;
  return (
    <span aria-hidden="true" className="relative grid shrink-0 place-items-center text-white" style={{ width: size, height: size, borderRadius: size * 0.28, background: bg }}>
      {channel === "sms" && <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>}
      {channel === "whatsapp" && <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3z" /><path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1-1.2 2 .8-.3 1.6c-3.5.3-8-4.2-7.7-7.7l1.6-.3.8 2z" /></svg>}
      {channel === "email" && <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>}
      {(channel === "app" || channel === "renter") && <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11.5 12 4l9 7.5" /><path d="M6 10v9h12v-9" /><path d="M10 15h4" /></svg>}
    </span>
  );
}
