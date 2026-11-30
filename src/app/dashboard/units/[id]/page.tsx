import { UnitDetail } from "@/components/details/units";

export default async function UnitPage({ params }: PageProps<"/dashboard/units/[id]">) {
  const { id } = await params;
  return <UnitDetail id={id} />;
}
