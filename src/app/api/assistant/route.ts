import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { MANAGER_UP, getSessionContext } from "@/lib/auth/context";
import { aiConfigured, askAssistant } from "@/lib/ai/assistant";
import { lagosToday } from "@/lib/dates";
import { withUser } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.object({
  conversationId: z.string().uuid().nullish(),
  message: z.string().trim().min(1, "Type a question first").max(2000, "Please keep questions under 2,000 characters"),
});

const HOURLY_LIMIT = 40;
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx?.business || !ctx.role) return json({ error: "Please sign in." }, 401);
  if (!ctx.subscription.active) return json({ error: "Your subscription has ended. Renew to keep using the assistant." }, 402);
  if (!MANAGER_UP.includes(ctx.role)) return json({ error: "The assistant is available to owners, admins and managers." }, 403);
  if (!aiConfigured()) return json({ error: "The AI assistant isn't set up yet. Ask your administrator to add the ANTHROPIC_API_KEY." }, 503);

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, 400);
  const { message } = parsed.data;
  const userId = ctx.user.id;
  const businessId = ctx.business.id;

  try {
    // Rate limit + conversation + save the question (RLS limits all of this to the caller's own conversations).
    const setup = await withUser(userId, async (db) => {
      const used = await db.query(
        "select count(*)::int as n from ai_messages m join ai_conversations c on c.id = m.conversation_id where c.user_id = $1 and m.role='user' and m.created_at > now() - interval '1 hour'",
        [userId],
      );
      if (used.rows[0].n >= HOURLY_LIMIT) return { limited: true as const };

      let conversationId = parsed.data.conversationId ?? null;
      if (conversationId) {
        const own = await db.query("select 1 from ai_conversations where id=$1 and business_id=$2 and user_id=$3", [conversationId, businessId, userId]);
        if (own.rowCount === 0) return { notFound: true as const };
      } else {
        const created = await db.query("insert into ai_conversations (business_id, user_id, title) values ($1,$2,$3) returning id", [businessId, userId, message.slice(0, 60)]);
        conversationId = created.rows[0].id as string;
      }
      await db.query("insert into ai_messages (conversation_id, business_id, role, content) values ($1,$2,'user',$3)", [conversationId, businessId, message]);
      const hist = await db.query(
        "select role, content from (select role, content, created_at from ai_messages where conversation_id=$1 order by created_at desc limit 20) x order by created_at",
        [conversationId],
      );
      return { conversationId: conversationId as string, history: hist.rows as { role: "user" | "assistant"; content: string }[] };
    });

    if ("limited" in setup) return json({ error: "You've reached the hourly question limit. Please try again a little later." }, 429);
    if ("notFound" in setup) return json({ error: "Conversation not found." }, 404);

    let reply: string;
    try {
      reply = await askAssistant({ userId, businessId, businessName: ctx.business.name, history: setup.history, today: lagosToday() });
    } catch (error) {
      console.error("assistant call failed", error);
      return json({ error: "The assistant is unavailable right now. Please try again in a moment.", conversationId: setup.conversationId }, 502);
    }

    await withUser(userId, async (db) => {
      await db.query("insert into ai_messages (conversation_id, business_id, role, content) values ($1,$2,'assistant',$3)", [setup.conversationId, businessId, reply]);
      await db.query("update ai_conversations set updated_at = now() where id=$1", [setup.conversationId]);
    });

    return json({ conversationId: setup.conversationId, reply });
  } catch (error) {
    console.error("assistant route failed", error);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
