"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { Select } from "@/components/select";
import { cx } from "@/components/ui";

export type Choice = { href: string; label: string; count?: number; description?: string; group?: string; icon?: ReactNode };

/**
 * On phones a row of filter chips or tabs takes too much room, so it becomes one dropdown (the same pattern as our
 * other systems). Show it with `sm:hidden` and keep the chips for larger screens with `hidden sm:flex`.
 */
export function MobileChoice({ label, choices, current, className }: { label: string; choices: Choice[]; current: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={cx("sm:hidden", pending && "opacity-60", className)}>
      <Select
        aria-label={label}
        value={current}
        onChange={(href) => href !== current && start(() => router.push(href, { scroll: false }))}
        options={choices.map((c) => ({
          value: c.href,
          label: c.count !== undefined ? `${c.label} (${c.count})` : c.label,
          description: c.description,
          group: c.group,
          icon: c.icon,
        }))}
      />
    </div>
  );
}
