import { diffDays } from "./format";

/**
 * Rent status is derived from the amounts, the due date, the property's grace period
 * and the demo clock, so it is always consistent with "today".
 */
export type RentStatus = "paid" | "partial" | "overdue" | "due" | "upcoming";

export function chargeStatus(
  c: { amountCents: number; paidCents: number; dueDate: string },
  graceDays: number,
  today: string,
): RentStatus {
  if (c.paidCents >= c.amountCents) return "paid";
  const daysPastDue = diffDays(today, c.dueDate);
  if (daysPastDue > graceDays) return "overdue";
  if (c.paidCents > 0) return "partial";
  if (diffDays(c.dueDate, today) <= 7) return "due";
  return "upcoming";
}

export const STATUS_LABEL: Record<RentStatus, string> = {
  paid: "Paid",
  partial: "Partial",
  overdue: "Overdue",
  due: "Due soon",
  upcoming: "Upcoming",
};

export const STATUS_TONE: Record<RentStatus, "green" | "amber" | "red" | "blue" | "gray"> = {
  paid: "green",
  partial: "amber",
  overdue: "red",
  due: "blue",
  upcoming: "gray",
};

export function lateFeeCents(
  rentCents: number,
  p: { lateFeeType: "flat" | "percent" | "none"; lateFeeValue: number; lateFeeCapCents: number | null },
) {
  if (p.lateFeeType === "none") return 0;
  const raw = p.lateFeeType === "flat" ? p.lateFeeValue : Math.round((rentCents * p.lateFeeValue) / 10_000);
  return p.lateFeeCapCents != null ? Math.min(raw, p.lateFeeCapCents) : raw;
}
