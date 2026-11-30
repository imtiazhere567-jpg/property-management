"use client";

import { useState } from "react";
import { Select } from "@/components/select";
import { formatDate } from "@/lib/format";
import { StartMoveOutButton } from "./owner-controls";

type Option = { leaseId: string; label: string; place: string; moving: boolean; moveOut: string; avatar: { name: string; color: string } };

export function StartCheckPicker({ options }: { options: Option[] }) {
  const [leaseId, setLeaseId] = useState(options[0]?.leaseId ?? "");
  if (options.length === 0) return <p className="text-sm text-espresso-500">No current tenants.</p>;
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <Select
        aria-label="Tenant moving out"
        className="sm:max-w-[460px] sm:flex-1"
        value={leaseId}
        onChange={setLeaseId}
        searchable
        searchPlaceholder="Search tenant or unit"
        options={options.map((o) => ({
          value: o.leaseId,
          label: o.label,
          description: `${o.place}${o.moving ? ` · moving out ${formatDate(o.moveOut)}` : ""}`,
          group: o.moving ? "Gave notice" : "Current tenants",
          avatar: o.avatar,
        }))}
      />
      {leaseId && <StartMoveOutButton key={leaseId} leaseId={leaseId} label="Start move-out check" />}
    </div>
  );
}
