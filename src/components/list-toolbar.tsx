"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { Select, type SelectOption } from "@/components/select";
import { cx } from "@/components/ui";

export type ToolbarFilter = { param: string; label: string; options: SelectOption[]; width?: string };

/**
 * Search box + filter dropdowns for a list screen. Everything lives in the URL query,
 * so filters survive refresh, back/forward and sharing, and the server does the filtering.
 */
export function ListToolbar({ placeholder = "Search…", filters = [], total, className }: { placeholder?: string; filters?: ToolbarFilter[]; total?: number; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "" || v === "all") next.delete(k);
      else next.set(k, v);
    }
    next.delete("page"); // any change starts again at page 1
    const s = next.toString();
    start(() => router.replace(`${pathname}${s ? `?${s}` : ""}`, { scroll: false }));
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const active = (params.get("q") ?? "") !== "" || filters.some((f) => params.get(f.param));
  return (
    <div role="search" className={cx("flex flex-wrap items-center gap-2.5", className)}>
      <label className="flex h-11 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-sand-300 bg-white px-3.5 focus-within:border-terracotta-500 focus-within:outline-3 focus-within:outline-terracotta-100 sm:max-w-[360px]">
        <Search size={16} aria-hidden="true" className="shrink-0 text-espresso-500" />
        <span className="sr-only">Search</span>
        <input
          type="search"
          value={q}
          placeholder={placeholder}
          onChange={(e) => {
            const v = e.target.value;
            setQ(v);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => push({ q: v.trim() || null }), 300);
          }}
          className="w-full bg-transparent text-sm outline-none placeholder:text-espresso-500"
        />
      </label>
      {filters.map((f) => (
        <div key={f.param} className={f.width ?? "w-[190px]"}>
          <Select
            aria-label={f.label}
            value={params.get(f.param) ?? "all"}
            onChange={(v) => push({ [f.param]: v })}
            options={[{ value: "all", label: `All ${f.label.toLowerCase()}` }, ...f.options]}
          />
        </div>
      ))}
      {active && (
        <button
          type="button"
          onClick={() => {
            setQ("");
            push(Object.fromEntries([["q", null], ...filters.map((f) => [f.param, null])]));
          }}
          className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-terracotta-700 hover:bg-terracotta-50"
        >
          <X size={15} aria-hidden="true" /> Clear
        </button>
      )}
      {total !== undefined && (
        <span className={cx("ml-auto text-[13px] text-espresso-500", pending && "opacity-50")} aria-live="polite">
          {total} {total === 1 ? "result" : "results"}
        </span>
      )}
    </div>
  );
}
