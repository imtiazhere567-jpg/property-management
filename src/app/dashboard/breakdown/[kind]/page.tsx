import { BreakdownDetail } from "@/components/details/breakdown";

export const metadata = { title: "Details" };

export default async function BreakdownPage({ params, searchParams }: PageProps<"/dashboard/breakdown/[kind]">) {
  const [{ kind }, sp] = await Promise.all([params, searchParams]);
  return <BreakdownDetail kind={kind} sp={sp} />;
}
