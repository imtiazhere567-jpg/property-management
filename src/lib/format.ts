/** Date and money helpers. Calendar dates are ISO strings (YYYY-MM-DD), handled in UTC so they never shift. */

export function toDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`);
}

export function isoOf(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number) {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return isoOf(d);
}

/** Whole days from b to a (a - b). */
export function diffDays(a: string, b: string) {
  return Math.round((toDate(a).getTime() - toDate(b).getTime()) / 86_400_000);
}

export function addMonths(iso: string, n: number) {
  const d = toDate(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return isoOf(d);
}

export function periodOf(iso: string) {
  return iso.slice(0, 7);
}

export function addPeriod(period: string, n: number) {
  return periodOf(addMonths(`${period}-01`, n));
}

/** Due date for a monthly period, clamped to the month's length (due day 31 in February -> 28th). */
export function dueDateFor(period: string, dueDay: number) {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${period}-${String(Math.min(dueDay, last)).padStart(2, "0")}`;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts });
const fDate = fmt({ month: "short", day: "numeric", year: "numeric" });
const fShort = fmt({ month: "short", day: "numeric" });
const fLong = fmt({ month: "long", day: "numeric" });
const fMonth = fmt({ month: "long", year: "numeric" });
const fMonthShort = fmt({ month: "short" });
const fTime = fmt({ hour: "numeric", minute: "2-digit" });
const fWeekday = fmt({ weekday: "long" });

export const formatDate = (iso: string) => fDate.format(toDate(iso));
export const formatShortDate = (iso: string) => fShort.format(toDate(iso));
export const formatLongDate = (iso: string) => fLong.format(toDate(iso));
export const formatMonth = (period: string) => fMonth.format(toDate(`${period}-01`));
export const formatMonthShort = (period: string) => fMonthShort.format(toDate(`${period}-01`));
export const formatWeekday = (iso: string) => fWeekday.format(toDate(iso));
export const formatTime = (d: Date | string) => fTime.format(new Date(d));

export function money(cents: number, opts: { cents?: boolean } = {}) {
  const showCents = opts.cents ?? cents % 100 !== 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(cents / 100);
}

export function moneyShort(cents: number) {
  const d = cents / 100;
  if (Math.abs(d) >= 1000) return `$${parseFloat((d / 1000).toFixed(d >= 10_000 ? 0 : 1))}k`;
  return `$${Math.round(d)}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** Relative description of a due date versus today, e.g. "in 4 days", "12 days late". */
export function relativeDue(dueDate: string, today: string) {
  const d = diffDays(dueDate, today);
  if (d === 0) return "due today";
  if (d === 1) return "due tomorrow";
  if (d > 1) return `due in ${d} days`;
  return `${-d} ${-d === 1 ? "day" : "days"} late`;
}
