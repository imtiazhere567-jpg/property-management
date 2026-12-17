import Link from "next/link";
import { MobileChoice } from "@/components/mobile-choice";
import { BellRing, Plug, SlidersHorizontal } from "lucide-react";
import { getDb } from "@/db";
import { PageHeader, cx } from "@/components/ui";
import { getAutomation, getGeneral } from "@/lib/server/core";
import { integrationStatus } from "@/lib/server/integrations";
import { GeneralForm, IntegrationsPanel, RemindersForm } from "./settings-forms";

export const metadata = { title: "Settings" };

const SECTIONS = [
  { id: "reminders", label: "Reminders", sub: "What goes out and when", icon: BellRing },
  { id: "integrations", label: "Connected apps", sub: "AI, payments, SMS, email", icon: Plug },
  { id: "general", label: "General", sub: "Business details", icon: SlidersHorizontal },
] as const;

export default async function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  const sp = await searchParams;
  const tab = SECTIONS.find((s) => s.id === sp.tab)?.id ?? "reminders";
  const db = await getDb();
  const [automation, general] = await Promise.all([getAutomation(db), getGeneral(db)]);

  return (
    <>
      <PageHeader title="Settings" sub="Control the automatic reminders, connect your apps and set your business details." />
      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <MobileChoice
          label="Settings section"
          current={`/dashboard/settings?tab=${tab}`}
          choices={SECTIONS.map((s) => ({ href: `/dashboard/settings?tab=${s.id}`, label: s.label, description: s.sub, icon: <s.icon size={16} aria-hidden="true" /> }))}
        />
        <nav aria-label="Settings sections" className="hidden gap-2 overflow-x-auto sm:flex lg:sticky lg:top-6 lg:flex-col lg:self-start">
          {SECTIONS.map((s) => (
            <Link
              key={s.id}
              href={`/dashboard/settings?tab=${s.id}`}
              aria-current={tab === s.id ? "page" : undefined}
              className={cx(
                "flex min-w-[200px] items-center gap-3 rounded-2xl border p-3 lg:min-w-0",
                tab === s.id ? "border-espresso-900 bg-white shadow-[var(--shadow-card)]" : "border-transparent hover:bg-white",
              )}
            >
              <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", tab === s.id ? "bg-terracotta-500 text-white" : "bg-sand-100 text-espresso-600")}>
                <s.icon size={18} aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-bold">{s.label}</span>
                <span className="block text-xs text-espresso-500">{s.sub}</span>
              </span>
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          {tab === "reminders" && <RemindersForm initial={automation} sendTime={general.sendTime} />}
          {tab === "integrations" && <IntegrationsPanel apps={integrationStatus()} />}
          {tab === "general" && <GeneralForm initial={general} />}
        </div>
      </div>
    </>
  );
}
