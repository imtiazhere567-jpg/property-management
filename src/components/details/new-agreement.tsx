import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewAgreementPicker } from "@/components/dashboard/agreement-picker";
import { Card, PageHeader } from "@/components/ui";
import { addMonths, periodOf } from "@/lib/format";
import { loadPortfolio, tenantOptions } from "@/lib/server/portfolio";

/** New rental agreement: shown as a popup from any screen, or as a page on a direct visit. */
export async function NewAgreement({ unitId, modal = false }: { unitId?: string; modal?: boolean }) {
  const p = await loadPortfolio();
  const order = { house: 0, plaza: 1, shop: 2 } as const;
  const vacant = p.unitViews
    .filter((u) => u.status === "vacant")
    .sort((a, b) => order[a.property.kind] - order[b.property.kind] || a.place.localeCompare(b.place))
    .map((u) => ({ id: u.id, place: u.place, propertyName: u.property.name, kind: u.property.kind, unitType: u.unitType, bedrooms: u.bedrooms, bathrooms: u.bathrooms, rentCents: u.marketRentCents, sqft: u.sizeSqft }));
  const tenants = tenantOptions(p);
  return (
    <>
      {!modal && (
        <Link href="/dashboard/agreements" className="flex w-max items-center gap-1.5 text-sm font-semibold text-terracotta-700 hover:underline"><ArrowLeft size={16} aria-hidden="true" /> Agreements</Link>
      )}
      <PageHeader title="New rental agreement" sub="Choose a vacant unit and fill in the tenant and terms. The agreement goes to the tenant's phone by WhatsApp, SMS and email to e-sign." />
      <Card className="max-w-[920px]">
        <NewAgreementPicker units={vacant} initialUnitId={unitId} defaultStart={`${periodOf(addMonths(p.today, 1))}-01`} tenants={tenants} />
      </Card>
    </>
  );
}
