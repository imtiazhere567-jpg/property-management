import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { messages, users } from "@/db/schema";
import { ListToolbar } from "@/components/list-toolbar";
import { Pagination, matches, paginate, param } from "@/components/pagination";
import { Avatar, Card, ChannelBadge, Empty, PageHeader } from "@/components/ui";
import { formatShortDate, formatTime } from "@/lib/format";

export const metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: PageProps<"/dashboard/messages">) {
  const sp = await searchParams;
  const q = param(sp, "q");
  const channel = param(sp, "channel");
  const who = param(sp, "who");
  const db = await getDb();
  const rows = await db.select({ m: messages, u: users }).from(messages).innerJoin(users, eq(users.id, messages.recipientId)).orderBy(desc(messages.sentAt));
  const filtered = rows.filter(
    ({ m, u }) => matches(q, u.name, u.company, m.subject, m.body) && (!channel || m.channel === channel) && (!who || u.role === who),
  );
  const page = paginate(filtered, sp, 25);

  return (
    <>
      <PageHeader title="Message log" sub="Every SMS, WhatsApp message and email RentFlow has sent. In this demo they arrive on the simulated phone." />
      <ListToolbar
        placeholder="Search a person, business or message text"
        total={filtered.length}
        filters={[
          { param: "channel", label: "Channels", options: [{ value: "sms", label: "SMS" }, { value: "whatsapp", label: "WhatsApp" }, { value: "email", label: "Email" }, { value: "app", label: "Owner alerts" }], width: "w-[170px]" },
          { param: "who", label: "Recipients", options: [{ value: "tenant", label: "Tenants" }, { value: "owner", label: "Owner" }], width: "w-[180px]" },
        ]}
      />
      <Card className="p-0 sm:p-0">
        {page.total === 0 ? (
          <div className="p-6"><Empty title="No messages match">Try a different search or clear the filters.</Empty></div>
        ) : (
          <ul>
            {page.rows.map(({ m, u }) => (
              <li key={m.id} className="grid grid-cols-[auto_1fr] gap-3 border-t border-sand-200 px-5 py-3.5 first:border-0 sm:grid-cols-[auto_1fr_auto]">
                <Avatar name={u.name} color={u.avatarColor} size={34} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-sm">{u.company ?? u.name}</b>
                    <ChannelBadge channel={m.channel} />
                    {m.subject && <span className="text-sm font-semibold text-espresso-600">{m.subject}</span>}
                  </div>
                  <p className="mt-0.5 text-[13.5px] text-espresso-600">{m.body}</p>
                </div>
                <div className="col-span-2 flex items-center gap-3 sm:col-span-1 sm:flex-col sm:items-end">
                  <time className="text-xs whitespace-nowrap text-espresso-500">{formatShortDate(m.sentAt.toISOString().slice(0, 10))} · {formatTime(m.sentAt)}</time>
                  {u.role !== "owner" && <Link href={`/phone?as=${u.id}`} className="text-xs font-semibold text-terracotta-700 hover:underline">See on phone</Link>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Pagination basePath="/dashboard/messages" sp={sp} {...page} label="messages" />
    </>
  );
}
