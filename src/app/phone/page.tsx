import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { PhoneShell } from "@/components/phone/phone-shell";
import { getPhoneData, phonePeople } from "@/lib/server/phone-data";

export const metadata = { title: "Tenant phone" };
export const dynamic = "force-dynamic";

export default async function PhonePage({ searchParams }: PageProps<"/phone">) {
  const sp = await searchParams;
  const as = typeof sp.as === "string" ? sp.as : "u_john";
  const embedded = sp.embed === "1";
  const db = await getDb();
  const [people, data] = await Promise.all([phonePeople(db), getPhoneData(db, as)]);
  if (!data) notFound();
  return <PhoneShell people={people} initial={data} embedded={embedded} />;
}
