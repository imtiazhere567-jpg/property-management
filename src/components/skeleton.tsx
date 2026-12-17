import { cx } from "@/components/ui";

/** Placeholder blocks shown instantly while a screen's data loads. */
export function Bone({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("animate-pulse rounded-xl bg-sand-200/70", className)} />;
}

export function PageSkeleton({ cards = 4, rows = 6 }: { cards?: number; rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Bone className="h-8 w-72" />
          <Bone className="h-4 w-96 max-w-[70vw]" />
        </div>
        <Bone className="hidden h-11 w-40 sm:block" />
      </div>
      <Bone className="h-11 w-full max-w-[720px]" />
      {cards > 0 && (
        <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: cards }, (_, i) => <Bone key={i} className="h-28" />)}
        </div>
      )}
      <div className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-sand-200 bg-white p-5">
        {Array.from({ length: rows }, (_, i) => <Bone key={i} className="h-10" />)}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading details" className="flex flex-col gap-5">
      <Bone className="h-3 w-24" />
      <Bone className="h-9 w-80" />
      <Bone className="h-4 w-96 max-w-full" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Bone className="h-72" />
        <Bone className="h-72" />
      </div>
      <Bone className="h-64" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
