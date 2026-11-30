import { DetailModal } from "@/components/detail-modal";
import { BreakdownDetail } from "@/components/details/breakdown";

/** A summary box's list, in a popup over the screen it was opened from. */
export default async function BreakdownPopup({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ kind }, sp] = await Promise.all([params, searchParams]);
  return (
    <DetailModal title="Details" fullHref={`/dashboard/breakdown/${kind}`}>
      <BreakdownDetail kind={kind} sp={sp} modal />
    </DetailModal>
  );
}
