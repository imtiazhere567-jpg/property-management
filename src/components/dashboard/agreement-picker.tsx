"use client";

import { useState } from "react";
import { Select } from "@/components/select";
import { Field } from "@/components/ui";
import { money } from "@/lib/format";
import { roomsForUnit } from "@/lib/condition";
import { NewAgreementForm, type TenantOption } from "./forms";

export type VacantUnit = { id: string; place: string; propertyName: string; kind: string; unitType: string; bedrooms: number | null; bathrooms: number | null; rentCents: number; sqft: number | null };

/** Pick a vacant unit, then fill in the agreement, all in one place. */
export function NewAgreementPicker({ units: fresh, initialUnitId, defaultStart, tenants }: { units: VacantUnit[]; initialUnitId?: string; defaultStart: string; tenants: TenantOption[] }) {
  // Keep the list this popup opened with: once an agreement is sent the unit is no longer vacant,
  // and the success message must stay visible after the page data refreshes.
  const [units] = useState(fresh);
  const [unitId, setUnitId] = useState(initialUnitId && units.some((u) => u.id === initialUnitId) ? initialUnitId : (units[0]?.id ?? ""));
  const unit = units.find((u) => u.id === unitId);
  if (units.length === 0) return <p className="text-sm text-espresso-500">Every unit is rented or has an agreement out. Add a property to create new vacant units.</p>;
  return (
    <div className="flex flex-col gap-6">
      <Field label="Vacant unit" htmlFor="unit" help={`${units.length} vacant ${units.length === 1 ? "unit" : "units"}`}>
        <Select
          id="unit"
          value={unitId}
          onChange={setUnitId}
          searchable
          searchPlaceholder="Search vacant units"
          options={units.map((u) => ({
            value: u.id,
            label: u.place,
            description: `${u.unitType}${u.sqft ? ` · ${u.sqft.toLocaleString()} sq ft` : ""} · ${money(u.rentCents)}/mo`,
            group: u.kind === "plaza" ? "Plazas" : u.kind === "house" ? "Houses" : "Shops",
          }))}
        />
      </Field>
      {unit && <NewAgreementForm key={unit.id} unitId={unit.id} slots={roomsForUnit(unit)} rentCents={unit.rentCents} commercial={unit.kind !== "house"} defaultStart={defaultStart} tenants={tenants} />}
    </div>
  );
}
