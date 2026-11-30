import { DetailModal } from "@/components/detail-modal";
import { DetailSkeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <DetailModal title="New agreement" fullHref="/dashboard/agreements/new">
      <DetailSkeleton />
    </DetailModal>
  );
}
