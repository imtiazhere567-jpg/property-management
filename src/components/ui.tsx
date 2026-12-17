import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { initials } from "@/lib/format";
import { STATUS_LABEL, STATUS_TONE, type RentStatus } from "@/lib/rent-status";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ---------- Logo ---------- */
export function LogoMark({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("inline-grid shrink-0 place-items-center bg-terracotta-500 text-white", className)}
      style={{ width: size, height: size, borderRadius: size * 0.28 }}
    >
      <svg width={size * 0.53} height={size * 0.53} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 11.5 12 4l9 7.5" />
        <path d="M6 10v9h12v-9" />
        {size >= 24 && <path d="M10 15h4" />}
      </svg>
    </span>
  );
}

export function Logo({ dark = false, size = 34 }: { dark?: boolean; size?: number }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 font-display font-extrabold tracking-[-0.035em]", dark ? "text-white" : "text-espresso-900")} style={{ fontSize: size * 0.6 }}>
      <LogoMark size={size} />
      RentFlow
    </span>
  );
}

/* ---------- Buttons ---------- */
type Variant = "primary" | "secondary" | "dark" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-terracotta-500 border-terracotta-500 text-white hover:bg-terracotta-600 hover:border-terracotta-600",
  secondary: "bg-white border-sand-200 text-espresso-900 hover:bg-sand-100",
  dark: "bg-espresso-900 border-espresso-900 text-white hover:bg-espresso-800",
  ghost: "bg-transparent border-transparent text-terracotta-700 hover:bg-terracotta-50",
  danger: "bg-white border-[#F0B8B0] text-st-red hover:bg-st-red-soft",
};
export function buttonClass(variant: Variant = "secondary", size: "md" | "sm" = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    size === "md" ? "h-11 px-[18px] text-sm" : "h-[34px] rounded-[9px] px-3 text-[13px]",
    variants[variant],
    extra,
  );
}
export function Button({ variant, size, className, ...rest }: ComponentProps<"button"> & { variant?: Variant; size?: "md" | "sm" }) {
  return <button type="button" {...rest} className={buttonClass(variant, size, className)} />;
}
export function ButtonLink({ variant, size, className, ...rest }: ComponentProps<typeof Link> & { variant?: Variant; size?: "md" | "sm" }) {
  return <Link {...rest} className={buttonClass(variant, size, className)} />;
}

/* ---------- Badges ---------- */
export type Tone = "green" | "amber" | "red" | "blue" | "gray" | "brand";
const tones: Record<Tone, string> = {
  green: "bg-st-green-soft text-st-green",
  amber: "bg-st-amber-soft text-st-amber",
  red: "bg-st-red-soft text-st-red",
  blue: "bg-st-blue-soft text-st-blue",
  gray: "bg-sand-100 text-espresso-600",
  brand: "bg-terracotta-100 text-terracotta-700",
};
export function Badge({ tone = "gray", children, dot = true, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-bold", tones[tone], className)}>
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
export function RentBadge({ status }: { status: RentStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export const UNIT_STATUS: Record<string, { label: string; tone: Tone }> = {
  vacant: { label: "Vacant", tone: "gray" },
  agreement_sent: { label: "Agreement sent", tone: "blue" },
  rented: { label: "Rented", tone: "green" },
  notice: { label: "Notice", tone: "amber" },
  inspection: { label: "Inspection", tone: "brand" },
};
export function UnitStatusBadge({ status }: { status: string }) {
  const s = UNIT_STATUS[status] ?? { label: status, tone: "gray" as Tone };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

/* ---------- Layout bits ---------- */
export function Card({ className, children, ...rest }: ComponentProps<"section">) {
  return (
    <section {...rest} className={cx("min-w-0 rounded-[var(--radius-card)] border border-sand-200 bg-white p-4 shadow-[var(--shadow-card)] sm:p-[22px]", className)}>
      {children}
    </section>
  );
}
export function CardHeader({ title, sub, action, id }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-[200px]">
        <h2 id={id} className="font-display text-[17px] font-extrabold">{title}</h2>
        {sub && <p className="mt-0.5 text-[13px] text-espresso-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
export function PageHeader({ title, sub, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-bold uppercase tracking-[0.1em] text-terracotta-500">{eyebrow}</div>}
        <h1 className="font-display text-[30px] font-extrabold leading-tight">{title}</h1>
        {sub && <p className="mt-1 text-espresso-500">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function Avatar({ name, color = "#F4EDE3", size = 36 }: { name: string; color?: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-grid shrink-0 place-items-center rounded-full font-bold text-espresso-900"
      style={{ width: size, height: size, background: color, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-sand-300 bg-sand-50 px-6 py-10 text-center">
      <p className="font-display text-base font-bold">{title}</p>
      {children && <div className="mt-1 text-sm text-espresso-500">{children}</div>}
    </div>
  );
}

export function Field({ label, htmlFor, help, children }: { label: string; htmlFor: string; help?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold">{label}</label>
      {children}
      {help && <span className="text-xs text-espresso-500">{help}</span>}
    </div>
  );
}
export const inputClass =
  "h-11 w-full rounded-xl border border-sand-300 bg-white px-3.5 text-espresso-900 placeholder:text-espresso-500/70 focus:border-terracotta-500 focus:outline-3 focus:outline-terracotta-100";

export function ChannelBadge({ channel }: { channel: string }) {
  const map: Record<string, { label: string; tone: Tone }> = {
    sms: { label: "SMS", tone: "blue" },
    whatsapp: { label: "WhatsApp", tone: "green" },
    email: { label: "Email", tone: "amber" },
    app: { label: "In-app", tone: "brand" },
  };
  const c = map[channel] ?? { label: channel, tone: "gray" as Tone };
  return <Badge tone={c.tone} dot={false} className="uppercase tracking-wide !text-[11px]">{c.label}</Badge>;
}
