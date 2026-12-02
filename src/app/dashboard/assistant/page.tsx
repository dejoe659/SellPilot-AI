import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageSquarePlus } from "lucide-react";
import { AssistantChat } from "@/components/assistant/chat";
import { PageHeader } from "@/components/ui/page";
import { aiConfigured } from "@/lib/ai/assistant";
import { MANAGER_UP, hasRole, requireBusiness } from "@/lib/auth/context";
import { cn } from "@/lib/cn";
import { withUser } from "@/lib/db";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "AI Assistant" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const ctx = await requireBusiness();
  if (!hasRole(ctx.role, MANAGER_UP)) redirect("/dashboard/sales");
  const { c } = await searchParams;
  const selected = c && uuid.safeParse(c).success ? c : null;

  const { conversations, messages } = await withUser(ctx.user.id, async (db) => {
    const list = await db.query(
      "select id, title from ai_conversations where business_id=$1 and user_id=$2 order by updated_at desc limit 15",
      [ctx.business.id, ctx.user.id],
    );
    const msgs = selected
      ? await db.query(
          "select role, content from ai_messages m where m.conversation_id=$1 and m.business_id=$2 and exists (select 1 from ai_conversations c where c.id = m.conversation_id and c.user_id=$3) order by created_at",
          [selected, ctx.business.id, ctx.user.id],
        )
      : { rows: [] };
    return { conversations: list.rows as { id: string; title: string }[], messages: msgs.rows as { role: "user" | "assistant"; content: string }[] };
  });

  const valid = selected && messages.length > 0 ? selected : null;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="AI Assistant" subtitle="Ask questions about your real sales, stock, customers and expenses." />
      <div className="grid gap-5 lg:grid-cols-[16rem_1fr]">
        <nav aria-label="Conversations" className="card h-fit p-3 max-lg:order-2">
          <Link href="/dashboard/assistant" className="btn-primary mb-2 w-full">
            <MessageSquarePlus className="h-4 w-4" /> New chat
          </Link>
          {conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-navy-400">Your past chats appear here.</p>
          ) : (
            <ul className="space-y-0.5">
              {conversations.map((cv) => (
                <li key={cv.id}>
                  <Link href={`/dashboard/assistant?c=${cv.id}`} className={cn("block truncate rounded-lg px-3 py-2 text-sm", valid === cv.id ? "bg-electric-50 font-medium text-electric-700" : "text-navy-600 hover:bg-navy-50")}>
                    {cv.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </nav>
        <AssistantChat key={valid ?? "new"} initialConversationId={valid} initialMessages={messages} configured={aiConfigured()} />
      </div>
    </div>
  );
}
