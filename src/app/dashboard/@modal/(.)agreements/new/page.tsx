import { DetailModal } from "@/components/detail-modal";
import { NewAgreement } from "@/components/details/new-agreement";

/** Opened from any screen: the new-agreement form in a popup. */
export default async function NewAgreementPopup({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { unit } = await searchParams;
  const unitId = typeof unit === "string" ? unit : undefined;
  return (
    <DetailModal title="New agreement" fullHref={`/dashboard/agreements/new${unitId ? `?unit=${unitId}` : ""}`}>
      <NewAgreement unitId={unitId} modal />
    </DetailModal>
  );
}
