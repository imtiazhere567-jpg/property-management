"use client";

import { useCallback, useState } from "react";
import { Pencil } from "lucide-react";
import { Card, CardHeader, buttonClass } from "@/components/ui";
import { money } from "@/lib/format";
import { EditPropertyForm, type EditableProperty } from "./forms";

/** Everything set on a property, with an Edit button that opens the form in place. */
export function PropertySettings({ prop }: { prop: EditableProperty }) {
  const [editing, setEditing] = useState(false);
  const done = useCallback(() => setEditing(false), []);
  const fee = prop.lateFeeType === "none" ? "No late fee" : prop.lateFeeType === "flat" ? `${money(prop.lateFeeValue)} flat` : `${prop.lateFeeValue / 100}% of rent`;
  const rows: [string, string][] = [
    ["Name", prop.name],
    ["Address", `${prop.address}, ${prop.city}, ${prop.state}`],
    ["Type", prop.kind],
    ...(prop.unit
      ? ([
          ["Asking rent", `${money(prop.unit.rentCents)}/mo`],
          ["Size", prop.unit.sqft ? `${prop.unit.sqft.toLocaleString()} sq ft` : "—"],
          ...(prop.kind === "house" ? ([["Rooms", `${prop.unit.bedrooms ?? 0} bed · ${prop.unit.bathrooms ?? 0} bath`]] as [string, string][]) : []),
        ] as [string, string][])
      : []),
    ["Late fee", fee],
    ["Grace period", `${prop.graceDays} days after the due date`],
    ["Deposit return", `within ${prop.depositReturnDays} days of move-out`],
  ];
  return (
    <Card aria-labelledby="ps-h">
      <CardHeader
        id="ps-h"
        title="Property settings"
        sub={editing ? "Changes apply to rent charged from now on." : "What this property was set up with."}
        action={!editing ? <button type="button" onClick={() => setEditing(true)} className={buttonClass("secondary", "sm")}><Pencil size={14} aria-hidden="true" /> Edit</button> : undefined}
      />
      {editing ? (
        <EditPropertyForm prop={prop} onDone={done} />
      ) : (
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-espresso-500">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
