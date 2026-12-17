"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "@/components/ui";
import { addDays, addMonths, formatDate, formatLongDate } from "@/lib/format";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const pad = (n: number) => String(n).padStart(2, "0");

export type QuickPick = { label: string; date: string };

/**
 * RentFlow's date picker: replaces the browser's <input type="date"> with a branded calendar (the same idea as the
 * branded dropdown). Value is "YYYY-MM-DD"; `name` posts it with a form. Click the month to jump months, arrow keys
 * move around the grid, and quick picks cover the common dates.
 */
export function DatePicker({
  value,
  onChange,
  name,
  id: idProp,
  label = "Date",
  min,
  max,
  today,
  quick = [],
  readOnly = false,
  dark = false,
  className,
}: {
  value: string;
  onChange?: (v: string) => void;
  name?: string;
  id?: string;
  label?: string;
  min?: string;
  max?: string;
  /** The demo's "today", marked on the calendar. */
  today?: string;
  quick?: QuickPick[];
  readOnly?: boolean;
  /** Taller field for the tenant phone. */
  dark?: boolean;
  className?: string;
}) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState((value || today || "2026-01-01").slice(0, 7));
  const [mode, setMode] = useState<"days" | "months">("days");
  const [focus, setFocus] = useState(value);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const W = Math.min(320, window.innerWidth - 16);
    const H = 400;
    const below = window.innerHeight - r.bottom;
    const up = below < H + 12 && r.top > below;
    setPos({ top: up ? Math.max(8, r.top - H - 6) : r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - W - 8)), width: W });
  }, []);
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) setOpen(false);
    };
    const onMove = (e: Event) => {
      if (!pop.current?.contains(e.target as Node)) place();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);
  useEffect(() => {
    if (open && mode === "days") (pop.current?.querySelector("[data-focus]") as HTMLElement | null)?.focus();
  }, [focus, open, mode, view]);

  const allowed = (d: string) => (!min || d >= min) && (!max || d <= max);
  const close = () => {
    setOpen(false);
    btn.current?.focus();
  };
  const pick = (d: string) => {
    if (!allowed(d)) return;
    onChange?.(d);
    close();
  };
  const show = () => {
    const start = value || today || min || "2026-01-01";
    setView(start.slice(0, 7));
    setFocus(start);
    setMode("days");
    setOpen(true);
  };

  const first = `${view}-01`;
  const lead = new Date(`${first}T00:00:00Z`).getUTCDay(); // Sunday first, as in the US
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i - lead));
  const [vy, vm] = view.split("-").map(Number) as [number, number];

  const onGridKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (step[e.key] !== undefined) {
      e.preventDefault();
      const n = addDays(focus, step[e.key]!);
      setFocus(n);
      if (n.slice(0, 7) !== view) setView(n.slice(0, 7));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const n = addMonths(focus, e.key === "PageUp" ? -1 : 1);
      setFocus(n);
      setView(n.slice(0, 7));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(focus);
    }
  };

  return (
    <div className={cx("relative min-w-0", className)}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={btn}
        id={id}
        type="button"
        disabled={readOnly}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${value ? formatLongDate(value) : "not set"}`}
        onClick={() => (open ? setOpen(false) : show())}
        className={cx(
          "flex w-full items-center gap-2.5 rounded-xl border text-left text-espresso-900 transition-colors",
          dark ? "h-12 px-3.5 text-[15px]" : "h-11 px-3.5",
          readOnly ? "cursor-default border-sand-200 bg-sand-50" : "bg-white",
          open ? "border-terracotta-500 outline-3 outline-terracotta-100" : !readOnly && "border-sand-300 hover:border-espresso-500",
        )}
      >
        <CalendarDays size={17} aria-hidden="true" className={readOnly ? "text-espresso-500" : "text-terracotta-600"} />
        <span className={cx("min-w-0 flex-1 truncate font-semibold tabular-nums", !value && "font-normal text-espresso-500")}>{value ? formatDate(value) : "Choose a date"}</span>
        {value && today && value === today && <span className="rounded-full bg-terracotta-100 px-2 text-[11px] font-bold text-terracotta-700">Today</span>}
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={pop}
            role="dialog"
            aria-label={`Choose ${label.toLowerCase()}`}
            onKeyDown={(e) => e.key === "Escape" && close()}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            className="fixed z-[120] flex flex-col gap-2.5 rounded-2xl border border-sand-200 bg-white p-3 text-espresso-900 shadow-[var(--shadow-pop)]"
          >
            <div className="flex items-center gap-1.5">
              <button type="button" aria-label={mode === "days" ? "Previous month" : "Previous year"} onClick={() => setView(mode === "days" ? addMonths(first, -1).slice(0, 7) : `${vy - 1}-${pad(vm)}`)} className="grid size-9 place-items-center rounded-[10px] border border-sand-200 hover:border-terracotta-300 hover:bg-terracotta-50">
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setMode(mode === "days" ? "months" : "days")} aria-label="Switch between days and months" className="h-9 flex-1 rounded-[10px] font-display text-[15px] font-extrabold hover:bg-sand-100">
                {mode === "days" ? `${MONTHS[vm - 1]} ${vy}` : vy}
              </button>
              <button type="button" aria-label={mode === "days" ? "Next month" : "Next year"} onClick={() => setView(mode === "days" ? addMonths(first, 1).slice(0, 7) : `${vy + 1}-${pad(vm)}`)} className="grid size-9 place-items-center rounded-[10px] border border-sand-200 hover:border-terracotta-300 hover:bg-terracotta-50">
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>

            {mode === "days" ? (
              <div role="grid" aria-label={`${MONTHS[vm - 1]} ${vy}`} onKeyDown={onGridKey} className="grid grid-cols-7 gap-[3px]">
                {DOW.map((d) => (
                  <span key={d} role="columnheader" className="py-1 text-center text-[11px] font-bold tracking-wide text-espresso-500 uppercase">{d}</span>
                ))}
                {cells.map((d) => {
                  const out = d.slice(0, 7) !== view;
                  const sel = d === value;
                  const ok = allowed(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      role="gridcell"
                      aria-selected={sel}
                      aria-label={formatLongDate(d)}
                      tabIndex={d === focus ? 0 : -1}
                      data-focus={d === focus ? "" : undefined}
                      disabled={!ok}
                      onClick={() => pick(d)}
                      className={cx(
                        "relative h-10 rounded-[10px] text-[13.5px] font-semibold tabular-nums",
                        sel ? "bg-terracotta-500 text-white" : ok && "hover:bg-terracotta-50",
                        !sel && out && "font-medium text-espresso-500/60",
                        !sel && d === today && "ring-[1.5px] ring-terracotta-300 ring-inset",
                        !ok && "cursor-not-allowed opacity-30",
                      )}
                    >
                      {Number(d.slice(8))}
                      {d === today && <span aria-hidden="true" className={cx("absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full", sel ? "bg-white" : "bg-terracotta-500")} />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {MONTHS.map((m, i) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setView(`${vy}-${pad(i + 1)}`);
                      setMode("days");
                    }}
                    className={cx("h-11 rounded-[10px] border text-sm font-semibold", i + 1 === vm ? "border-terracotta-500 bg-terracotta-500 text-white" : "border-sand-200 hover:border-terracotta-300 hover:bg-terracotta-50")}
                  >
                    {m.slice(0, 3)}
                  </button>
                ))}
              </div>
            )}

            {quick.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-sand-200 pt-2.5">
                {quick.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    disabled={!allowed(q.date)}
                    onClick={() => pick(q.date)}
                    className={cx("h-8 rounded-full border px-3 text-xs font-bold disabled:opacity-30", q.date === value ? "border-espresso-900 bg-espresso-900 text-white" : "border-sand-200 hover:border-terracotta-300")}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
