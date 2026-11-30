import { DetailModal } from "@/components/detail-modal";
import { DetailSkeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <DetailModal title="Move-out comparison" fullHref="/dashboard/comparisons">
      <DetailSkeleton />
    </DetailModal>
  );
}
