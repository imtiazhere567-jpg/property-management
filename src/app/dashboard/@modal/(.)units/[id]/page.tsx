import { DetailModal } from "@/components/detail-modal";
import { UnitDetail } from "@/components/details/units";

/** Opened from another screen: the same details in a popup over that screen. */
export default async function UnitDetailPopup({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <DetailModal title="Unit details" fullHref={`/dashboard/units/${id}`}>
      <UnitDetail id={id} modal />
    </DetailModal>
  );
}
