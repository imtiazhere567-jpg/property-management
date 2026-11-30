import { DetailModal } from "@/components/detail-modal";
import { DetailSkeleton } from "@/components/skeleton";

/** The popup opens instantly; its content streams in. */
export default function Loading() {
  return (
    <DetailModal title="Unit details" fullHref="/dashboard/units">
      <DetailSkeleton />
    </DetailModal>
  );
}
