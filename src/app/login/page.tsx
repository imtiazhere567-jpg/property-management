import Link from "next/link";
import { redirect } from "next/navigation";
import { Smartphone } from "lucide-react";
import { Logo } from "@/components/ui";
import { getCurrentUser } from "@/lib/server/session";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/demo-login";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user && user.role === "owner") redirect("/dashboard");

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <section className="flex flex-col px-6 py-6 sm:px-12">
        <Link href="/" aria-label="RentFlow home" className="self-start"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <h1 className="font-display text-[34px] leading-tight font-extrabold tracking-[-0.03em]">Welcome back</h1>
          <p className="mt-2 text-[15px] text-espresso-600">Log in to manage rent, agreements and tenants.</p>
          <LoginForm email={DEMO_EMAIL} password={DEMO_PASSWORD} />
          <div className="mt-5 rounded-2xl border border-sand-200 bg-sand-50 p-4 text-sm text-espresso-600">
            <p className="font-bold text-espresso-900">Demo account</p>
            <p className="mt-1">The owner login is filled in for you: <b className="break-all">{DEMO_EMAIL}</b> · <b>{DEMO_PASSWORD}</b></p>
          </div>
          <div className="my-6 flex items-center gap-3 text-xs font-semibold tracking-wide text-espresso-500 uppercase">
            <span className="h-px flex-1 bg-sand-200" />Tenants<span className="h-px flex-1 bg-sand-200" />
          </div>
          <Link href="/phone" className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4 hover:border-espresso-900">
            <span className="grid size-11 place-items-center rounded-xl bg-espresso-800 text-white"><Smartphone size={20} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Open the tenant phone</span>
              <span className="block text-[13px] text-espresso-500">Tenants don&apos;t log in: they get links by SMS, WhatsApp and email.</span>
            </span>
          </Link>
        </div>
        <p className="text-xs text-espresso-500">Portfolio demo · all data is fictional</p>
      </section>

      <aside aria-hidden="true" className="relative hidden overflow-hidden bg-espresso-800 p-12 text-white lg:flex lg:flex-col lg:justify-end">
        <div className="absolute -top-24 -right-24 size-[420px] rounded-full bg-terracotta-500/25 blur-3xl" />
        <div className="absolute top-16 left-12 right-12 rounded-[24px] bg-white/[0.06] p-6 ring-1 ring-white/10 backdrop-blur">
          <p className="text-xs font-bold tracking-[0.12em] text-terracotta-300 uppercase">This month</p>
          <p className="mt-2 font-display text-[40px] font-extrabold tracking-[-0.03em]">$71,940</p>
          <p className="text-sm text-sand-300">collected of $82,400 expected</p>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-[87%] rounded-full bg-terracotta-300" /></div>
          <div className="mt-6 grid grid-cols-3 gap-3 text-sm">
            {[["10", "Houses"], ["5", "Plazas"], ["3", "Shops"]].map(([n, l]) => (
              <div key={l} className="rounded-xl bg-white/[0.06] p-3"><p className="font-display text-2xl font-extrabold">{n}</p><p className="text-sand-300">{l}</p></div>
            ))}
          </div>
        </div>
        <div className="relative">
          <p className="font-display text-2xl font-extrabold leading-snug tracking-[-0.02em]">Invoices, reminders and receipts go out on their own. You just watch the rent come in.</p>
        </div>
      </aside>
    </main>
  );
}
