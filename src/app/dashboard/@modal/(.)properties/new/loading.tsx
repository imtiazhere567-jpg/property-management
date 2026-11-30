import { DetailModal } from "@/components/detail-modal";
import { DetailSkeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <DetailModal title="Add property" fullHref="/dashboard/properties/new">
      <DetailSkeleton />
    </DetailModal>
  );
}
