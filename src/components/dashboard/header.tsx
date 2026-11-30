"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  ArrowUpRight, BarChart3, Bell, Building2, ChevronsUpDown, Clock, FileSignature, LayoutDashboard, LogOut, MessageSquare, RotateCcw, ScanSearch, Settings,
  Smartphone, Users, Wallet,
} from "lucide-react";
import { advanceClockAction, logout, resetDemoAction } from "@/app/actions";
import { markNotificationsRead } from "@/app/dashboard/actions";
import { Avatar, Logo, cx } from "@/components/ui";
import { formatDate, formatShortDate, formatTime, formatWeekday } from "@/lib/format";

type NavItem = { href: string; label: string; icon: typeof Wallet; exact?: boolean; count?: "overdue" | "pendingAgreements" };
const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Portfolio", items: [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/dashboard/properties", label: "Properties", icon: Building2 },
    { href: "/dashboard/agreements", label: "Agreements", icon: FileSignature, count: "pendingAgreements" },
    { href: "/dashboard/tenants", label: "Tenants", icon: Users },
    { href: "/dashboard/comparisons", label: "Comparisons", icon: ScanSearch },
  ] },
  { group: "Money", items: [
    { href: "/dashboard/rent", label: "Rent", icon: Wallet, count: "overdue" },
    { href: "/dashboard/reports", label: "Reports", icon: BarChart3 },
  ] },
  { group: "Tenants hear from you", items: [{ href: "/dashboard/messages", label: "Messages", icon: MessageSquare }] },
];
const SETTINGS: NavItem = { href: "/dashboard/settings", label: "Settings", icon: Settings };
const ALL: NavItem[] = [...NAV.flatMap((g) => g.items), SETTINGS];

export type HeaderNotification = { id: string; subject: string | null; body: string; link: string | null; sentAt: string; readAt: string | null };
type Counts = { overdue: number; pendingAgreements: number };
type HeaderUser = { name: string; avatarColor: string; company: string | null };

/** The owner app's frame: a sidebar on large screens, a top bar with scrolling tabs on small ones. */
export function DashboardChrome({
  user,
  demoDate,
  notifications,
  counts,
  children,
}: {
  user: HeaderUser;
  demoDate: string;
  notifications: HeaderNotification[];
  counts: Counts;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));
  const current = ALL.find((t) => isActive(t.href, t.exact));

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      {/* Sidebar */}
      <div className="hidden lg:block lg:bg-espresso-900">
      <aside className="flex flex-col overflow-y-auto text-white lg:sticky lg:top-0 lg:h-screen">
        <Link href="/dashboard" aria-label="RentFlow overview" className="px-6 pt-6 pb-5">
          <Logo dark size={32} />
        </Link>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-5 px-3">
          {NAV.map((g) => (
            <div key={g.group}>
              <p className="px-3 pb-1.5 text-[11px] font-bold tracking-[0.12em] text-white/40 uppercase">{g.group}</p>
              <ul className="flex flex-col gap-0.5">
                {g.items.map((t) => (
                  <li key={t.href}>
                    <SideLink href={t.href} label={t.label} icon={t.icon} active={isActive(t.href, t.exact)} count={t.count ? counts[t.count] : 0} tone={t.count === "overdue" ? "red" : "blue"} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="mt-auto flex flex-col gap-0.5 pb-2">
            <SideLink href={SETTINGS.href} label={SETTINGS.label} icon={SETTINGS.icon} active={isActive(SETTINGS.href)} />
            <Link href="/phone" target="_blank" className="flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-white/70 hover:bg-white/[0.06] hover:text-white">
              <Smartphone size={18} aria-hidden="true" /> Tenant phone <ArrowUpRight size={14} aria-hidden="true" className="ml-auto text-white/40" />
            </Link>
          </div>
        </nav>
        <div className="px-3 pb-3">
          <DemoClock demoDate={demoDate} variant="card" />
        </div>
        <div className="border-t border-white/10 p-3">
          <UserMenu user={user} variant="sidebar" />
        </div>
      </aside>
      </div>

      <div className="min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-sand-200 bg-sand-50/90 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-7">
            <Link href="/dashboard" aria-label="RentFlow overview" className="lg:hidden"><Logo size={30} /></Link>
            <div className="hidden min-w-0 lg:block">
              <p className="truncate font-display text-[15px] font-extrabold">{current?.label ?? "Dashboard"}</p>
              <p className="truncate text-xs text-espresso-500">{user.company} · {formatWeekday(demoDate)}, {formatDate(demoDate)}</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="lg:hidden"><DemoClock demoDate={demoDate} variant="bar" /></div>
              <NotificationBell notifications={notifications} />
              <div className="lg:hidden"><UserMenu user={user} variant="bar" /></div>
            </div>
          </div>
          <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-2.5 [scrollbar-width:none] lg:hidden">
            {ALL.map((t) => {
              const active = isActive(t.href, t.exact);
              return (
                <Link key={t.href} href={t.href} prefetch={true} aria-current={active ? "page" : undefined} className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold", active ? "bg-espresso-900 text-white" : "text-espresso-600 hover:bg-sand-100")}>
                  <t.icon size={15} aria-hidden="true" />
                  <PendingLabel label={t.label} />
                </Link>
              );
            })}
          </nav>
        </header>
        <main className="mx-auto flex max-w-[1360px] flex-col gap-5 px-4 pt-6 pb-16 sm:px-7">{children}</main>
      </div>
    </div>
  );
}

function SideLink({ href, label, icon: Icon, active, count = 0, tone = "blue" }: { href: string; label: string; icon: typeof Wallet; active: boolean; count?: number; tone?: "red" | "blue" }) {
  return (
    <Link
      href={href}
      prefetch={true}
      aria-current={active ? "page" : undefined}
      className={cx(
        "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors",
        active ? "bg-white/[0.1] text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white",
      )}
    >
      {active && <span aria-hidden="true" className="absolute top-2 bottom-2 -left-3 w-1 rounded-r-full bg-terracotta-300" />}
      <Icon size={18} aria-hidden="true" className={active ? "text-terracotta-300" : ""} />
      <PendingLabel label={label} />
      {count > 0 && <span className={cx("ml-auto rounded-full px-2 text-[11px] leading-5 font-bold text-white", tone === "red" ? "bg-st-red" : "bg-st-blue")}>{count}</span>}
    </Link>
  );
}

/** Link text that reacts the moment it's clicked, before the next screen has loaded. */
function PendingLabel({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return (
    <span className={cx("flex items-center gap-1.5", pending && "opacity-70")}>
      {label}
      {pending && <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />}
    </span>
  );
}

function DemoClock({ demoDate, variant }: { demoDate: string; variant: "card" | "bar" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const advance = (days: number) =>
    start(async () => {
      await advanceClockAction(days);
      router.refresh();
    });
  const btn = "h-8 rounded-lg px-2.5 text-xs font-bold disabled:opacity-50";
  if (variant === "bar") {
    return (
      <div role="group" aria-label="Demo clock" className="flex h-10 items-center gap-1 rounded-xl border border-sand-200 bg-white pr-1 pl-2.5 text-espresso-600">
        <Clock size={15} aria-hidden="true" />
        <b className={cx("mr-1 text-sm text-espresso-900 tabular-nums", pending && "opacity-50")}>{formatShortDate(demoDate)}</b>
        <button type="button" disabled={pending} onClick={() => advance(1)} className={cx(btn, "border border-sand-200 bg-sand-100")}>+1 day</button>
      </div>
    );
  }
  return (
    <div role="group" aria-label="Demo clock" className="rounded-2xl bg-white/[0.06] p-3.5 ring-1 ring-white/10">
      <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-terracotta-300 uppercase"><Clock size={13} aria-hidden="true" />Demo clock</p>
      <p className={cx("mt-1 font-display text-lg font-extrabold tabular-nums", pending && "opacity-50")}>{formatDate(demoDate)}</p>
      <p className="mt-0.5 text-xs leading-snug text-white/55">The demo&apos;s &ldquo;today&rdquo;. Move it forward to watch invoices, reminders and late fees go out.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={pending} onClick={() => advance(1)} className={cx(btn, "bg-terracotta-500 text-white hover:bg-terracotta-600")}>{pending ? "…" : "+1 day"}</button>
        <button type="button" disabled={pending} onClick={() => advance(7)} className={cx(btn, "bg-white/10 text-white hover:bg-white/15")}>+1 week</button>
      </div>
    </div>
  );
}

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function NotificationBell({ notifications }: { notifications: HeaderNotification[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const unread = notifications.filter((n) => !n.readAt).length;
  const ref = useOutsideClose(open, () => setOpen(false));
  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread) {
      await markNotificationsRead();
      router.refresh();
    }
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className="relative grid size-10 place-items-center rounded-xl border border-sand-200 bg-white text-espresso-600 hover:bg-sand-100"
      >
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && <span className="absolute -top-1 -right-1 rounded-full border-2 border-sand-50 bg-st-red px-1.5 text-[10px] leading-4 font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(380px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-[var(--shadow-pop)]">
          <div className="border-b border-sand-200 px-4 py-3 font-display font-bold">Notifications</div>
          <ul className="max-h-[420px] overflow-y-auto">
            {notifications.length === 0 && <li className="px-4 py-6 text-center text-sm text-espresso-500">Nothing yet.</li>}
            {notifications.map((n) => (
              <li key={n.id} className="border-b border-sand-200 last:border-0">
                <Link href={n.link ?? "/dashboard"} onClick={() => setOpen(false)} className="block px-4 py-3 hover:bg-sand-50">
                  <div className="flex items-start gap-2">
                    {!n.readAt && <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-terracotta-500" />}
                    <div className="min-w-0">
                      <p className="text-sm font-bold">{n.subject}</p>
                      <p className="mt-0.5 text-[13px] text-espresso-600">{n.body}</p>
                      <p className="mt-1 text-xs text-espresso-500">
                        {formatShortDate(n.sentAt.slice(0, 10))} · {formatTime(n.sentAt)}
                      </p>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function UserMenu({ user, variant }: { user: HeaderUser; variant: "sidebar" | "bar" }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const ref = useOutsideClose(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      {variant === "sidebar" ? (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Account menu for ${user.name}`} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-white/[0.06]">
          <Avatar name={user.name} color={user.avatarColor} size={36} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{user.name}</span>
            <span className="block truncate text-xs text-white/50">Owner · {user.company}</span>
          </span>
          <ChevronsUpDown size={16} aria-hidden="true" className="text-white/50" />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Account menu for ${user.name}`} className="rounded-full">
          <Avatar name={user.name} color={user.avatarColor} size={40} />
        </button>
      )}
      {open && (
        <div className={cx("absolute w-64 rounded-2xl border border-sand-200 bg-white p-2 text-espresso-900 shadow-[var(--shadow-pop)]", variant === "sidebar" ? "bottom-full left-0 mb-2" : "right-0 mt-2")}>
          <div className="px-3 py-2">
            <p className="font-bold">{user.name}</p>
            <p className="text-xs text-espresso-500">Owner · {user.company}</p>
          </div>
          <Link href="/dashboard/settings" onClick={() => setOpen(false)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-sand-100">
            <Settings size={16} aria-hidden="true" /> Settings
          </Link>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!confirm("Reset the demo? All changes go back to the starting data.")) return;
                await resetDemoAction();
                setOpen(false);
                router.refresh();
              })
            }
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-sand-100 disabled:opacity-50"
          >
            <RotateCcw size={16} aria-hidden="true" /> {pending ? "Resetting…" : "Reset demo data"}
          </button>
          <form action={logout}>
            <button type="submit" className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-sand-100">
              <LogOut size={16} aria-hidden="true" /> Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
