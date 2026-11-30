import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot, Check, MessageSquareWarning, Smartphone } from "lucide-react";
import { getDb } from "@/db";
import { LogPaymentForm } from "@/components/dashboard/forms";
import { AddItemForm, CompareButton, ItemEditor, LeasePhotos, SendReportButton } from "@/components/condition/owner-controls";
import { Avatar, Badge, ButtonLink, Card, CardHeader, PageHeader, cx } from "@/components/ui";
import { REPORT_STATUS } from "@/lib/condition";
import { formatDate, money, plural } from "@/lib/format";
import { getDemoDate } from "@/lib/server/core";
import { loadReport, photoSrc } from "@/lib/server/condition";

const STEPS = ["Move-out photos", "AI comparison", "Your review", "Tenant approves", "Settled"];

/** One move-out comparison. A page on direct visits, a popup when opened from a list. */
export async function ComparisonDetail({ id, modal = false }: { id: string; modal?: boolean }) {
  const db = await getDb();
  const [d, today] = await Promise.all([loadReport(db, id), getDemoDate(db)]);
  if (!d) notFound();
  const { report: r, slots, photos, items, tenant, lease, charge } = d;
  const before = photos.filter((p) => p.phase === "move_in").map((p) => ({ room: p.room, url: photoSrc(p), source: p.source }));
  const after = photos.filter((p) => p.phase === "move_out").map((p) => ({ room: p.room, url: photoSrc(p), source: p.source }));
  const editable = r.status === "collecting" || r.status === "compared" || r.status === "disputed";
  const pairs = slots.filter((s) => before.some((b) => b.room === s.room) && after.some((a) => a.room === s.room));
  const damage = items.filter((i) => i.kind === "damage" && i.include);
  const totalCents = damage.reduce((s, i) => s + i.costCents, 0);
  const shownTotal = editable ? totalCents : r.totalCents;
  const fromDeposit = r.settlement === "deposit" ? Math.min(shownTotal, r.depositCents) : 0;
  const refund = r.settlement === "separate" ? r.depositCents : r.depositCents - Math.min(shownTotal, r.depositCents);
  const step = r.status === "collecting" ? 0 : r.status === "compared" || r.status === "disputed" ? 2 : r.status === "sent" ? 3 : 4;
  const st = REPORT_STATUS[r.status]!;
  const first = tenant.name.split(" ")[0];

  return (
    <>
      {!modal && (
        <Link href="/dashboard/comparisons" className="flex w-max items-center gap-1.5 text-sm font-semibold text-terracotta-700 hover:underline"><ArrowLeft size={16} aria-hidden="true" /> All comparisons</Link>
      )}
      <PageHeader
        eyebrow={`Move-out check #${r.number}`}
        title={d.place}
        sub={`${tenant.company ?? tenant.name} · lease ${formatDate(lease.startDate)} – ${formatDate(lease.endDate)} · deposit ${money(r.depositCents)}`}
        actions={<Badge tone={st.tone}>{st.label}</Badge>}
      />

      <ol className="grid grid-cols-5 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-col gap-1.5">
            <span className={cx("h-1.5 rounded-full", i < step || (i === 4 && r.status === "settled") ? "bg-terracotta-500" : i === step ? "bg-terracotta-300" : "bg-sand-200")} />
            <span className={cx("text-[11.5px] font-semibold", i <= step ? "text-espresso-900" : "text-espresso-500")}>{s}</span>
          </li>
        ))}
      </ol>

      {r.status === "disputed" && r.tenantComment && (
        <div className="flex gap-3 rounded-2xl border border-st-red/30 bg-st-red-soft p-4 text-sm text-st-red">
          <MessageSquareWarning size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p><b>{first} disputed this check{r.respondedOn ? ` on ${formatDate(r.respondedOn)}` : ""}:</b> &ldquo;{r.tenantComment}&rdquo; Change the items below and send a revised check.</p>
        </div>
      )}

      {editable && (
        <Card aria-labelledby="mo-h">
          <CardHeader
            id="mo-h"
            title="1. Move-out photos"
            sub="Take the same rooms again: upload photos or use the camera live. Each one sits next to the move-in photo the tenant signed with."
            action={<span className="text-sm text-espresso-500">{after.length}/{slots.length}</span>}
          />
          {before.length === 0 ? (
            <p className="rounded-xl bg-st-amber-soft px-4 py-3 text-sm text-st-amber">This lease has no move-in photos, so there is nothing to compare against. Add the damage yourself below.</p>
          ) : (
            <LeasePhotos leaseId={lease.id} phase="move_out" slots={slots} photos={after} before={before} />
          )}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-sand-200 pt-4">
            <p className="max-w-[520px] text-[13px] text-espresso-600">
              {pairs.length ? `${plural(pairs.length, "room")} ready to compare.` : "Add at least one move-out photo to compare."} AI marks each difference as damage or normal wear and tear and suggests a repair cost. You decide what to charge.
            </p>
            <CompareButton reportId={r.id} again={r.status !== "collecting"} disabled={pairs.length === 0} />
          </div>
        </Card>
      )}

      {r.status !== "collecting" && (
        <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
          <Card aria-labelledby="cmp-h">
            <CardHeader id="cmp-h" title={editable ? "2. Comparison and your review" : "Comparison"} sub={r.comparedOn ? `Compared ${formatDate(r.comparedOn)}` : undefined} />
            {r.aiNote && (
              <div className={cx("mb-4 flex gap-2.5 rounded-xl px-3.5 py-3 text-[13px]", r.aiStatus === "done" ? "bg-st-blue-soft text-st-blue" : r.aiStatus === "failed" ? "bg-st-red-soft text-st-red" : "bg-sand-100 text-espresso-600")}>
                <Bot size={17} aria-hidden="true" className="mt-0.5 shrink-0" />
                <p>{r.aiStatus === "done" && <b>AI ({r.aiModel}): </b>}{r.aiNote}</p>
              </div>
            )}
            <div className="flex flex-col gap-5">
              {slots.map((s) => {
                const b = before.find((x) => x.room === s.room);
                const a = after.find((x) => x.room === s.room);
                const its = items.filter((i) => i.room === s.room);
                if (!a && its.length === 0) return null;
                return (
                  <section key={s.room} aria-label={s.label} className="rounded-2xl border border-sand-200 p-3.5">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="font-display font-extrabold">{s.label}</h3>
                      {its.length === 0 ? <Badge tone="green">No new damage</Badge> : <span className="text-xs font-semibold text-espresso-500">{plural(its.filter((i) => i.kind === "damage").length, "damage item")}{its.some((i) => i.kind === "wear") ? ` · ${its.filter((i) => i.kind === "wear").length} wear` : ""}</span>}
                    </div>
                    {(b || a) && (
                      <div className="grid grid-cols-2 gap-2.5">
                        {[["Move-in", b], ["Move-out", a]].map(([label, ph]) => (
                          <figure key={label as string} className="m-0">
                            {ph ? <a href={(ph as { url: string }).url} target="_blank" rel="noreferrer"><img src={(ph as { url: string }).url} alt={`${s.label}, ${label}`} className="aspect-[4/3] w-full rounded-xl object-cover" /></a> : <div className="grid aspect-[4/3] place-items-center rounded-xl bg-sand-100 text-xs text-espresso-500">No photo</div>}
                            <figcaption className="mt-1 text-center text-[11.5px] font-semibold text-espresso-500">{label as string}</figcaption>
                          </figure>
                        ))}
                      </div>
                    )}
                    {its.length > 0 && (
                      <div className="mt-3 flex flex-col gap-2">
                        {its.map((i) => (
                          <ItemEditor key={i.id} editable={editable} item={{ id: i.id, label: i.label, description: i.description, kind: i.kind, costCents: i.costCents, include: i.include, source: i.source, confidence: i.confidence, severity: i.severity }} />
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
              {items.filter((i) => !slots.some((s) => s.room === i.room)).map((i) => (
                <ItemEditor key={i.id} editable={editable} item={{ id: i.id, label: i.label, description: i.description, kind: i.kind, costCents: i.costCents, include: i.include, source: i.source, confidence: i.confidence, severity: i.severity }} />
              ))}
              {editable && <AddItemForm reportId={r.id} rooms={slots} />}
            </div>
          </Card>

          <div className="flex flex-col gap-5 xl:sticky xl:top-24 xl:self-start">
            <Card aria-labelledby="sum-h">
              <CardHeader id="sum-h" title="Deposit" />
              <dl className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between"><dt className="text-espresso-600">Security deposit</dt><dd className="font-bold tabular-nums">{money(r.depositCents)}</dd></div>
                <div className="flex justify-between"><dt className="text-espresso-600">Damage ({damage.length})</dt><dd className="font-bold text-st-red tabular-nums">− {money(shownTotal)}</dd></div>
                {r.settlement === "separate" && <div className="flex justify-between"><dt className="text-espresso-600">Paid separately</dt><dd className="font-bold tabular-nums">{money(shownTotal)}</dd></div>}
                <div className="mt-1 flex justify-between border-t border-sand-200 pt-2.5 text-base">
                  <dt className="font-bold">{r.settlement ? "Refund to tenant" : shownTotal > r.depositCents ? "Tenant owes extra" : "Refund to tenant"}</dt>
                  <dd className="font-display font-extrabold tabular-nums">{!r.settlement && shownTotal > r.depositCents ? money(shownTotal - r.depositCents) : money(Math.max(0, refund))}</dd>
                </div>
              </dl>
              {editable && (
                <div className="mt-4 flex flex-col items-stretch gap-2 border-t border-sand-200 pt-4">
                  <SendReportButton reportId={r.id} total={totalCents} resend={r.status === "disputed"} />
                  <p className="text-xs text-espresso-500">{first} gets the before and after photos for each item by SMS, WhatsApp and email, and approves or disputes on their phone.</p>
                </div>
              )}
            </Card>

            <Card aria-labelledby="who-h">
              <div className="flex items-center gap-3">
                <Avatar name={tenant.name} color={tenant.avatarColor} size={40} />
                <div className="min-w-0">
                  <p id="who-h" className="truncate font-bold">{tenant.company ?? tenant.name}</p>
                  <p className="text-xs text-espresso-500">{tenant.phone}</p>
                </div>
              </div>
              <ol className="mt-4 flex flex-col gap-2 text-[13px]">
                <Event done text={`Move-out check started`} date={r.startedOn} />
                {r.comparedOn && <Event done text="Photos compared" date={r.comparedOn} />}
                {r.sentOn && <Event done text={`Sent to ${first}`} date={r.sentOn} />}
                {r.respondedOn && <Event done text={r.status === "disputed" ? `${first} disputed` : `${first} approved · ${r.settlement === "deposit" ? "from deposit" : "paying separately"}`} date={r.respondedOn} />}
                {r.settledOn && <Event done text="Settled" date={r.settledOn} />}
              </ol>
              <ButtonLink href={`/phone?as=${tenant.id}`} variant="dark" size="sm" className="mt-4 w-full"><Smartphone size={14} aria-hidden="true" /> Open {first}&apos;s phone</ButtonLink>
            </Card>

            {r.status === "sent" && <p className="rounded-2xl bg-st-blue-soft p-4 text-sm text-st-blue">Waiting for {first} to review it on their phone (sent {r.sentOn ? formatDate(r.sentOn) : ""}).</p>}

            {charge && (
              <Card aria-labelledby="inv-h">
                <CardHeader id="inv-h" title="Damage invoice" sub={charge.invoiceNo ?? undefined} action={charge.paidCents >= charge.amountCents ? <Badge tone="green">Paid</Badge> : <Badge tone="amber">{money(charge.amountCents - charge.paidCents)} open</Badge>} />
                <p className="text-sm text-espresso-600">
                  {r.settlement === "deposit" ? `Paid from the deposit${charge.paidCents < charge.amountCents ? "; the rest is still owed" : ""}.` : `${first} chose to pay separately. Log it here when you receive the cash or transfer.`}
                </p>
                {charge.paidCents < charge.amountCents && (
                  <div className="mt-3">
                    <LogPaymentForm charges={[{ id: charge.id, label: `Move-out damage (${charge.invoiceNo})`, balance: charge.amountCents - charge.paidCents }]} />
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
      <span className="sr-only">Demo date {today}</span>
    </>
  );
}

function Event({ text, date, done }: { text: string; date: string; done?: boolean }) {
  return (
    <li className="flex items-start gap-2">
      <span className={cx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full", done ? "bg-terracotta-500 text-white" : "bg-sand-200")}><Check size={10} aria-hidden="true" /></span>
      <span className="flex-1">{text}</span>
      <time className="text-espresso-500">{formatDate(date)}</time>
    </li>
  );
}
