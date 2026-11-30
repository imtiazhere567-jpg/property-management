import { PropertyDetail } from "@/components/details/properties";

export default async function PropertyPage({ params }: PageProps<"/dashboard/properties/[id]">) {
  const { id } = await params;
  return <PropertyDetail id={id} />;
}
