import { DetailModal } from "@/components/detail-modal";
import { PropertyDetail } from "@/components/details/properties";

/** Opened from another screen: the same details in a popup over that screen. */
export default async function PropertyDetailPopup({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <DetailModal title="Property details" fullHref={`/dashboard/properties/${id}`}>
      <PropertyDetail id={id} modal />
    </DetailModal>
  );
}
