"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Polls /api/version and refreshes the server-rendered page when anything changes,
 * e.g. a tenant pays or signs on the phone while the owner dashboard is open.
 */
export function LiveRefresh({ interval = 2500 }: { interval?: number }) {
  const router = useRouter();
  const last = useRef<string | null>(null);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { version } = (await r.json()) as { version: string };
        if (last.current !== null && last.current !== version && !stop) router.refresh();
        last.current = version;
      } catch {
        /* offline or restarting; try again next tick */
      }
    };
    tick();
    const id = setInterval(tick, interval);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [router, interval]);
  return null;
}
