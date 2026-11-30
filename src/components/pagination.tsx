import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "@/components/ui";

type SP = Record<string, string | string[] | undefined>;

/** Reads a single string query parameter. */
export function param(sp: SP, key: string) {
  const v = sp[key];
  return typeof v === "string" ? v : "";
}

/** Case-insensitive "does any of these fields contain the search text". */
export function matches(q: string, ...fields: (string | null | undefined)[]) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return fields.some((f) => f?.toLowerCase().includes(needle));
}

export function paginate<T>(items: T[], sp: SP, pageSize: number) {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(pages, Math.max(1, parseInt(param(sp, "page") || "1", 10) || 1));
  const start = (page - 1) * pageSize;
  return { rows: items.slice(start, start + pageSize), page, pages, total: items.length, from: items.length ? start + 1 : 0, to: Math.min(items.length, start + pageSize) };
}

/** Page links that keep every other query parameter (filters, search, month…). */
export function Pagination({ basePath, sp, page, pages, total, from, to, pageParam = "page", label = "results" }: { basePath: string; sp: SP; page: number; pages: number; total: number; from: number; to: number; pageParam?: string; label?: string }) {
  if (total === 0) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== pageParam) q.set(k, v);
    if (p > 1) q.set(pageParam, String(p));
    const s = q.toString();
    return `${basePath}${s ? `?${s}` : ""}`;
  };
  // Compact page list: 1 … 4 5 6 … 12
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1]! > 1) items.push("gap");
    items.push(n);
  });
  const btn = "grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm font-semibold";
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 px-1 py-1">
      <p className="text-[13px] text-espresso-500">
        Showing <b className="text-espresso-900">{from}–{to}</b> of <b className="text-espresso-900">{total}</b> {label}
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          {page > 1 ? (
            <Link href={href(page - 1)} scroll={false} aria-label="Previous page" className={cx(btn, "border border-sand-200 bg-white hover:bg-sand-100")}><ChevronLeft size={16} /></Link>
          ) : (
            <span className={cx(btn, "border border-sand-200 text-sand-300")} aria-hidden="true"><ChevronLeft size={16} /></span>
          )}
          {items.map((n, i) =>
            n === "gap" ? (
              <span key={`g${i}`} className="px-1 text-espresso-500" aria-hidden="true">…</span>
            ) : (
              <Link key={n} href={href(n)} scroll={false} aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} className={cx(btn, n === page ? "bg-espresso-900 text-white" : "hover:bg-sand-100")}>
                {n}
              </Link>
            ),
          )}
          {page < pages ? (
            <Link href={href(page + 1)} scroll={false} aria-label="Next page" className={cx(btn, "border border-sand-200 bg-white hover:bg-sand-100")}><ChevronRight size={16} /></Link>
          ) : (
            <span className={cx(btn, "border border-sand-200 text-sand-300")} aria-hidden="true"><ChevronRight size={16} /></span>
          )}
        </div>
      )}
    </nav>
  );
}
