"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Maximize2, X } from "lucide-react";

/**
 * Popup that shows an item's full details over the current screen. Closing it (X, Escape or
 * clicking outside) goes back, so the screen underneath keeps its scroll position and filters.
 */
export function DetailModal({ children, title, fullHref }: { children: ReactNode; title: string; fullHref: string }) {
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && router.back();
    document.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [router]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <button type="button" aria-label="Close details" onClick={() => router.back()} className="absolute inset-0 cursor-default bg-espresso-900/40 backdrop-blur-[2px]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative flex h-full w-full max-w-[1120px] flex-col bg-sand-50 shadow-[var(--shadow-phone)] outline-none sm:rounded-l-[28px]"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-sand-200 px-4 sm:px-7">
          <p className="truncate text-sm font-semibold text-espresso-500">{title}</p>
          <div className="flex items-center gap-1">
            <a href={fullHref} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-espresso-600 hover:bg-sand-100" title="Open as a full page">
              <Maximize2 size={15} aria-hidden="true" /> <span className="hidden sm:inline">Full page</span>
            </a>
            <button type="button" onClick={() => router.back()} aria-label="Close" className="grid size-10 place-items-center rounded-xl text-espresso-600 hover:bg-sand-100">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="flex flex-col gap-5 px-4 pt-6 pb-16 sm:px-7">{children}</div>
        </div>
      </div>
    </div>
  );
}
