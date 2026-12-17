"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  ArrowUpRight, BarChart3, Bell, Building2, ChevronsUpDown, Clock, FileSignature, LayoutDashboard, LogOut, MessageSquare, RotateCcw, ScanSearch, Settings,
  Menu, Smartphone, Users, Wallet, X,
} from "lucide-react";
import { advanceClockAction, logout, resetDemoAction } from "@/app/actions";
import { markNotificationsRead } from "@/app/dashboard/actions";
import { Avatar, Logo, LogoMark, cx } from "@/components/ui";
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

/**
 * The owner app's frame. On a computer the menu is a fixed sidebar. On a phone or tablet it becomes a dark top bar
 * (menu button + page name) and the same sidebar slides in from the left, the pattern used in our other systems.
 * The menu closes when a page is chosen, on Escape, or when the dimmed page is tapped.
 */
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
  // The menu remembers the page it was opened on, so choosing another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const waiting = counts.overdue + counts.pendingAgreements;

  useEffect(() => {
    if (!open) return;
    const f = requestAnimationFrame(() => closeBtn.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenOn(null);
        menuBtn.current?.focus();
      }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(f);
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const close = () => {
    setOpenOn(null);
    menuBtn.current?.focus();
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      {/* Phone / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-[calc(58px+env(safe-area-inset-top))] items-center gap-1.5 bg-espresso-900 pt-[env(safe-area-inset-top)] pr-3 pl-1.5 text-white lg:hidden">
        <button
          ref={menuBtn}
          type="button"
          onClick={() => setOpenOn(pathname)}
          aria-expanded={open}
          aria-controls="owner-nav"
          className="relative grid size-11 shrink-0 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white"
        >
          <Menu size={24} aria-hidden="true" />
          <span className="sr-only">Open menu{waiting ? `, ${waiting} need attention` : ""}</span>
          {waiting > 0 && <span aria-hidden="true" className="absolute top-1 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-st-red px-1 text-[10.5px] font-bold ring-2 ring-espresso-900">{waiting > 99 ? "99+" : waiting}</span>}
        </button>
        <Link href="/dashboard" aria-label="RentFlow overview" className="grid size-9 shrink-0 place-items-center"><LogoMark size={30} /></Link>
        <div className="ml-1 min-w-0 flex-1 leading-tight">
          <p className="truncate font-display text-[15px] font-extrabold">{current?.label ?? "RentFlow"}</p>
          <p className="truncate text-[11.5px] text-white/55">{user.company ?? "RentFlow"}</p>
        </div>
        <DemoClock demoDate={demoDate} variant="chip" />
        <NotificationBell notifications={notifications} dark />
      </header>

      {open && <div aria-hidden="true" onClick={close} className="fixed inset-0 z-40 bg-espresso-900/60 backdrop-blur-[2px] lg:hidden" />}

      {/* Sidebar: fixed on a computer, slides in on a phone */}
      <div
        id="owner-nav"
        className={cx(
          "fixed inset-y-0 left-0 z-50 h-dvh w-[min(86vw,300px)] bg-espresso-900 duration-200 ease-out motion-reduce:transition-none lg:visible lg:static lg:z-auto lg:h-auto lg:w-auto lg:translate-x-0 lg:shadow-none lg:transition-none",
          open ? "visible translate-x-0 shadow-2xl transition-[translate]" : "invisible -translate-x-full transition-[translate,visibility]",
        )}
      >
      <aside aria-label="Menu" className="relative flex h-full flex-col overflow-y-auto pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white lg:sticky lg:top-0 lg:h-screen lg:p-0">
        <button ref={closeBtn} type="button" onClick={close} aria-label="Close menu" className="absolute top-[calc(14px+env(safe-area-inset-top))] right-2.5 grid size-10 place-items-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white lg:hidden">
          <X size={20} />
        </button>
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
        {/* Computer top bar */}
        <header className="sticky top-0 z-20 hidden border-b border-sand-200 bg-sand-50/90 backdrop-blur lg:block">
          <div className="flex h-16 items-center gap-3 px-7">
            <div className="min-w-0">
              <p className="truncate font-display text-[15px] font-extrabold">{current?.label ?? "Dashboard"}</p>
              <p className="truncate text-xs text-espresso-500">{user.company} · {formatWeekday(demoDate)}, {formatDate(demoDate)}</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <NotificationBell notifications={notifications} />
            </div>
          </div>
        </header>
        <main className="mx-auto flex max-w-[1360px] flex-col gap-4 px-4 pt-5 pb-16 sm:gap-5 sm:px-7 sm:pt-6">{children}</main>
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

function DemoClock({ demoDate, variant }: { demoDate: string; variant: "card" | "chip" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const advance = (days: number) =>
    start(async () => {
      await advanceClockAction(days);
      router.refresh();
    });
  const btn = "h-8 rounded-lg px-2.5 text-xs font-bold disabled:opacity-50";
  if (variant === "chip") {
    // Phone top bar: the demo date, tap to move it on by a day (+1 week lives in the menu).
    return (
      <button type="button" disabled={pending} onClick={() => advance(1)} aria-label={`Demo date ${formatDate(demoDate)}. Move forward one day`} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-2.5 text-white hover:bg-white/15 disabled:opacity-60">
        <Clock size={14} aria-hidden="true" className="text-terracotta-300" />
        <span className="text-left leading-none">
          <b className="block text-[12.5px] tabular-nums">{formatShortDate(demoDate)}</b>
          <span className="block text-[10.5px] font-bold text-terracotta-300">{pending ? "…" : "+1 day"}</span>
        </span>
      </button>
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

function NotificationBell({ notifications, dark = false }: { notifications: HeaderNotification[]; dark?: boolean }) {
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
        className={cx("relative grid size-10 shrink-0 place-items-center rounded-xl", dark ? "text-white/80 hover:bg-white/10 hover:text-white" : "border border-sand-200 bg-white text-espresso-600 hover:bg-sand-100")}
      >
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && <span className={`absolute -top-1 -right-1 rounded-full border-2 bg-st-red ${dark ? "border-espresso-900" : "border-sand-50"} px-1.5 text-[10px] leading-4 font-bold text-white`}>{unread}</span>}
      </button>
      {open && (
        <div className="absolute -right-1 mt-2 w-[min(380px,calc(100vw-24px))] text-espresso-900 overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-[var(--shadow-pop)]">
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
