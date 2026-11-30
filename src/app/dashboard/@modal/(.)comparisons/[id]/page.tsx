import { DetailModal } from "@/components/detail-modal";
import { ComparisonDetail } from "@/components/details/comparison";

/** Opened from a list: the comparison in a popup over that screen. */
export default async function ComparisonPopup({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <DetailModal title="Move-out comparison" fullHref={`/dashboard/comparisons/${id}`}>
      <ComparisonDetail id={id} modal />
    </DetailModal>
  );
}
