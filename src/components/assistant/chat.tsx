"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Summarise my sales for the last 30 days",
  "What are my best-selling products?",
  "Which items are low on stock?",
  "Who owes me money?",
  "Write an Instagram caption for my best seller",
  "Where am I spending the most?",
];

export function AssistantChat({ initialConversationId, initialMessages, configured }: { initialConversationId: string | null; initialMessages: Msg[]; configured: boolean }) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: message }]);
    setInput("");
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string; conversationId?: string };
      if (data.conversationId && !conversationId) {
        setConversationId(data.conversationId);
        window.history.replaceState(null, "", `/dashboard/assistant?c=${data.conversationId}`);
      }
      if (!res.ok || !data.reply) {
        if (res.status === 401) return router.push("/login");
        setError(data.error ?? "Something went wrong. Please try again.");
      } else {
        setMessages((m) => [...m, { role: "assistant", content: data.reply as string }]);
        router.refresh();
      }
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card flex h-[calc(100vh-14rem)] min-h-[28rem] flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
        {messages.length === 0 && (
          <div className="mx-auto max-w-xl py-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-electric-50 text-electric-600">
              <Sparkles className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-navy-950">Ask about your business</h2>
            <p className="mt-1 text-sm text-navy-500">I read your real sales, stock, customers and expenses to answer.</p>
            {configured && (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-navy-100 px-3.5 py-1.5 text-sm text-navy-700 transition hover:border-electric-400 hover:bg-electric-50/50">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed", m.role === "user" ? "bg-electric-600 text-white" : "bg-navy-50 text-navy-900")}>{m.content}</div>
          </div>
        ))}

        {busy && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl bg-navy-50 px-4 py-2.5 text-sm text-navy-500" role="status">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking your records…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {(error || !configured) && (
        <p role="alert" className="border-t border-red-100 bg-red-50 px-4 py-2 text-sm font-medium text-red-700">
          {error ?? "The AI assistant isn't set up yet. Add ANTHROPIC_API_KEY to the server environment."}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="flex items-end gap-2 border-t border-navy-100 p-3"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Ask a question about your business…"
          aria-label="Your question"
          className="input max-h-32 min-h-[2.75rem] flex-1 resize-none"
        />
        <button type="submit" disabled={busy || !input.trim() || !configured} className="btn-primary h-11 shrink-0 px-4" aria-label="Send">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
