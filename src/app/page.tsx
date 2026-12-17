import Link from "next/link";
import { Building2, CalendarClock, FileSignature, LayoutDashboard, MessageCircle, Smartphone, Wallet } from "lucide-react";
import { Logo, buttonClass } from "@/components/ui";
import { openSplitScreen } from "./actions";

const steps = [
  { icon: Building2, title: "Add your portfolio", text: "Houses, plazas with floors of shops and offices, and standalone shops, each unit with its own rent." },
  { icon: FileSignature, title: "Agreement by WhatsApp", text: "Create an agreement, send it by WhatsApp and SMS, the tenant e-signs on their phone and the unit is rented." },
  { icon: Wallet, title: "Rent on autopilot", text: "Reminders before and on the due date, pay links, receipts, and late fees by each state's rules." },
  { icon: CalendarClock, title: "Renewals and move-outs", text: "Renewal offers 90 and 60 days before a lease ends; the tenant accepts, asks to talk or gives notice right from their phone." },
];

export default function Home() {
  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-5 sm:px-6">
        <Logo />
        <span className="rounded-full border border-sand-200 bg-white px-3 py-1 text-xs font-semibold text-espresso-600"><span className="sm:hidden">Demo · fictional data</span><span className="hidden sm:inline">Portfolio demo · all data is fictional</span></span>
      </header>

      <section className="mx-auto grid max-w-[1200px] grid-cols-1 gap-10 px-5 pt-6 pb-16 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div className="min-w-0">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-terracotta-500">Property management for US owners</p>
          <h1 className="font-display text-[38px] font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-[56px]">
            Rent, agreements and renewals, handled.
          </h1>
          <p className="mt-5 max-w-[560px] text-lg text-espresso-600">
            RentFlow runs a portfolio of 10 houses, 5 plazas and 3 shops. Owners work in the web app; tenants get everything on
            their phone by WhatsApp, SMS and email. Try both sides below: every button is live.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link href="/login" className={buttonClass("primary", "md", "h-14 w-full justify-start px-5 text-[15px]")}>
              <LayoutDashboard size={20} aria-hidden="true" />
              Log in as the owner
            </Link>
            <Link href="/phone" className={buttonClass("dark", "md", "h-14 w-full justify-start px-5 text-[15px]")}>
              <Smartphone size={20} aria-hidden="true" />
              Open the tenant phone
            </Link>
            <form action={openSplitScreen} className="sm:col-span-2">
              <button type="submit" className={buttonClass("secondary", "md", "h-auto min-h-14 w-full justify-start px-5 py-3 text-left text-[15px] whitespace-normal")}>
                <MessageCircle size={20} aria-hidden="true" />
                <span className="min-w-0 flex-1 whitespace-normal">Split screen: owner dashboard and tenant phone side by side</span>
                <span className="ml-auto shrink-0 rounded-full bg-terracotta-100 px-2.5 py-0.5 text-xs text-terracotta-700">Best demo</span>
              </button>
            </form>
          </div>
          <p className="mt-4 text-sm text-espresso-500">No sign-up. Messages never leave the app: they arrive on the simulated phone.</p>
        </div>

        <div className="rounded-[28px] bg-espresso-800 p-7 text-white shadow-[var(--shadow-phone)]">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-terracotta-300">What the demo shows</p>
          <ul className="mt-5 flex flex-col gap-5">
            {steps.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 text-terracotta-300">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-base font-bold">{title}</p>
                  <p className="mt-0.5 text-sm text-sand-300">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
