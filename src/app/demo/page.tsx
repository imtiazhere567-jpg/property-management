import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/ui";
import { requireOwner } from "@/lib/server/session";

export const metadata = { title: "Split-screen demo" };

/** Owner dashboard and tenant phone side by side: act on one, watch the other update. */
export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  await requireOwner();
  const sp = await searchParams;
  const as = typeof sp.as === "string" ? sp.as : "u_john";
  return (
    <div className="flex h-screen flex-col bg-sand-100">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-sand-200 bg-sand-50 px-4">
        <Link href="/" className="flex items-center gap-1.5 text-sm font-semibold text-terracotta-700 hover:underline"><ArrowLeft size={16} aria-hidden="true" /> Home</Link>
        <Logo size={26} />
        <p className="hidden text-sm text-espresso-600 md:block">Left: the owner&apos;s web app. Right: a tenant&apos;s phone. Act on one side and watch the other update within seconds.</p>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_440px]">
        <iframe src="/dashboard" title="Owner dashboard" className="h-full w-full border-0 border-r border-sand-200 bg-sand-50" />
        <iframe src={`/phone?as=${encodeURIComponent(as)}&embed=1`} title="Tenant phone" className="hidden h-full w-full border-0 lg:block" />
      </div>
    </div>
  );
}
