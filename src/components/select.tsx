"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Avatar, cx } from "@/components/ui";

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
  group?: string;
  avatar?: { name: string; color?: string };
  icon?: ReactNode;
};

type Props = {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string; // posts the value with a form via a hidden input
  id?: string;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  "aria-label"?: string;
  className?: string;
  size?: "md" | "sm";
  disabled?: boolean;
};

/**
 * RentFlow's dropdown: a branded listbox that replaces the browser's native <select> popup.
 * Keyboard: arrows / Home / End move, Enter selects, Escape closes, typing filters (searchable) or jumps.
 */
export function Select({
  options,
  value,
  defaultValue,
  onChange,
  name,
  id,
  placeholder = "Choose…",
  searchable,
  searchPlaceholder = "Search…",
  className,
  size = "md",
  disabled,
  ...aria
}: Props) {
  const autoId = useId();
  const baseId = id ?? autoId;
  const listId = `${baseId}-list`;
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const selected = options.find((o) => o.value === current);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [dropUp, setDropUp] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.description ?? ""} ${o.group ?? ""}`.toLowerCase().includes(q));
  }, [options, query]);

  const choose = (v: string) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
    setOpen(false);
    setQuery("");
    trigger.current?.focus();
  };

  const openList = () => {
    if (disabled) return;
    setOpen(true);
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
  };

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && (setOpen(false), setQuery(""));
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Open upwards when there isn't room below; focus the search box.
  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const r = trigger.current.getBoundingClientRect();
    setDropUp(window.innerHeight - r.bottom < 300 && r.top > window.innerHeight - r.bottom);
    if (searchable) search.current?.focus();
    else list.current?.focus();
  }, [open, searchable]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      setQuery("");
      trigger.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(filtered.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = filtered[active];
      if (o) choose(o.value);
    } else if (e.key === "Tab") {
      setOpen(false);
    } else if (!searchable && e.key.length === 1) {
      // Type-to-jump for short lists.
      const now = Date.now();
      typed.current.text = now - typed.current.at > 700 ? e.key.toLowerCase() : typed.current.text + e.key.toLowerCase();
      typed.current.at = now;
      const i = filtered.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setActive(i);
    }
  };

  const renderVisual = (o: SelectOption, small = false) =>
    o.avatar ? <Avatar name={o.avatar.name} color={o.avatar.color} size={small ? 24 : 30} /> : o.icon ? <span className="shrink-0 text-espresso-500">{o.icon}</span> : null;

  return (
    <div ref={wrap} className={cx("relative min-w-0", className)}>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        ref={trigger}
        id={baseId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={aria["aria-label"]}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        className={cx(
          "flex w-full items-center gap-2.5 rounded-xl border bg-white text-left text-espresso-900 transition-colors disabled:opacity-50",
          size === "md" ? "h-11 px-3.5" : "h-9 px-3 text-sm",
          open ? "border-terracotta-500 outline-3 outline-terracotta-100" : "border-sand-300 hover:border-espresso-500",
        )}
      >
        {selected && renderVisual(selected, true)}
        <span className={cx("min-w-0 flex-1 truncate", !selected && "text-espresso-500")}>
          {selected ? (
            <>
              <span className="font-semibold">{selected.label}</span>
              {selected.description && <span className="text-espresso-500"> · {selected.description}</span>}
            </>
          ) : (
            placeholder
          )}
        </span>
        <ChevronDown size={18} aria-hidden="true" className={cx("shrink-0 text-espresso-500 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div
          className={cx(
            "absolute right-0 left-0 z-50 min-w-[220px] overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-[var(--shadow-pop)]",
            dropUp ? "bottom-full mb-2" : "top-full mt-2",
          )}
        >
          {searchable && (
            <div className="flex items-center gap-2 border-b border-sand-200 px-3.5">
              <Search size={16} aria-hidden="true" className="text-espresso-500" />
              <input
                ref={search}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={filtered[active] ? `${baseId}-opt-${active}` : undefined}
                aria-label={searchPlaceholder}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKey}
                placeholder={searchPlaceholder}
                className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-espresso-500"
              />
            </div>
          )}
          <ul
            ref={list}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={baseId}
            aria-activedescendant={!searchable && filtered[active] ? `${baseId}-opt-${active}` : undefined}
            onKeyDown={searchable ? undefined : onKey}
            className="max-h-72 overflow-y-auto p-1.5 outline-none"
          >
            {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-espresso-500">No matches</li>}
            {filtered.map((o, i) => {
              const header = o.group && (i === 0 || filtered[i - 1].group !== o.group) ? o.group : null;
              const isSel = o.value === current;
              return (
                <li key={o.value} role="presentation">
                  {header && <p className="px-3 pt-2.5 pb-1 text-[11px] font-bold tracking-[0.08em] text-terracotta-500 uppercase">{header}</p>}
                  <div
                    id={`${baseId}-opt-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={isSel}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(o.value)}
                    className={cx(
                      "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm",
                      i === active ? "bg-sand-100" : "",
                      isSel && "text-terracotta-700",
                    )}
                  >
                    {renderVisual(o)}
                    <span className="min-w-0 flex-1">
                      <span className={cx("block truncate", isSel ? "font-bold" : "font-semibold text-espresso-900")}>{o.label}</span>
                      {o.description && <span className="block truncate text-xs text-espresso-500">{o.description}</span>}
                    </span>
                    {isSel && <Check size={16} aria-hidden="true" className="shrink-0 text-terracotta-500" />}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
