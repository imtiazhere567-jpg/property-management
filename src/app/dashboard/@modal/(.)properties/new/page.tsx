import { DetailModal } from "@/components/detail-modal";
import { NewPropertyForm } from "@/components/dashboard/forms";
import { Card, PageHeader } from "@/components/ui";

/** Opened from any screen: the add-property form in a popup. */
export default function NewPropertyPopup() {
  return (
    <DetailModal title="Add property" fullHref="/dashboard/properties/new">
      <PageHeader title="Add a property" sub="A house, a plaza with floors of shops and offices, or a single shop." />
      <Card className="max-w-[920px]">
        <NewPropertyForm />
      </Card>
    </DetailModal>
  );
}
