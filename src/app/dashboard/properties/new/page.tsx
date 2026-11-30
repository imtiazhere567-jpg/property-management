import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NewPropertyForm } from "@/components/dashboard/forms";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Add property" };

export default function NewPropertyPage() {
  return (
    <>
      <Link href="/dashboard/properties" className="flex w-max items-center gap-1.5 text-sm font-semibold text-terracotta-700 hover:underline"><ArrowLeft size={16} aria-hidden="true" /> All properties</Link>
      <PageHeader title="Add a property" sub="A house, a plaza with floors of shops and offices, or a single shop." />
      <Card className="max-w-[920px]">
        <NewPropertyForm />
      </Card>
    </>
  );
}
