import { ComparisonDetail } from "@/components/details/comparison";

export const metadata = { title: "Move-out comparison" };

export default async function ComparisonPage({ params }: PageProps<"/dashboard/comparisons/[id]">) {
  const { id } = await params;
  return <ComparisonDetail id={id} />;
}
