import { NewAgreement } from "@/components/details/new-agreement";

export const metadata = { title: "New agreement" };

export default async function NewAgreementPage({ searchParams }: PageProps<"/dashboard/agreements/new">) {
  const { unit } = await searchParams;
  return <NewAgreement unitId={typeof unit === "string" ? unit : undefined} />;
}
