import Link from "next/link";
import { BarChart3, Boxes, FileText, Sparkles, Users, Wallet } from "lucide-react";
import { Logo } from "@/components/logo";

const features = [
  { icon: BarChart3, title: "Sales & receipts", text: "Record sales in seconds and hand customers a clean receipt." },
  { icon: Boxes, title: "Inventory control", text: "Live stock levels with low-stock alerts before you run out." },
  { icon: Users, title: "Customers & debts", text: "Know who owes you what, with full purchase history." },
  { icon: Wallet, title: "Expenses & profit", text: "Real profit from real records - not guesswork." },
  { icon: FileText, title: "Professional invoices", text: "Send PDF invoices and track paid vs unpaid." },
  { icon: Sparkles, title: "AI business assistant", text: "Ask questions about your own numbers and get clear actions." },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-navy-950 text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo light />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-medium text-navy-100 hover:text-white">
            Sign in
          </Link>
          <Link href="/register" className="btn-primary">
            Get started
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-5 pb-16 pt-14 text-center sm:pt-24">
        <span className="animate-fade-up inline-block rounded-full border border-electric-500/30 bg-electric-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-electric-300">
          Built for Nigerian businesses
        </span>
        <h1 className="animate-fade-up mx-auto mt-6 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
          Run Your Business <span className="text-electric-400">Smarter</span>
        </h1>
        <p className="animate-fade-up mx-auto mt-5 max-w-2xl text-base text-navy-200 sm:text-lg">
          Sales, stock, customers, expenses and invoices - all in one place, with an AI assistant that reads your
          actual records and tells you what to do next.
        </p>
        <div className="animate-fade-up mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/register" className="btn-primary px-6 py-3 text-base">
            Start your 14-day free trial
          </Link>
          <Link href="/login" className="btn border border-white/15 px-6 py-3 text-base text-white hover:bg-white/5">
            Sign in
          </Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-24 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-electric-500/40 hover:bg-white/[0.06]">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-electric-500/15 text-electric-300">
              <Icon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1.5 text-sm text-navy-200">{text}</p>
          </div>
        ))}
      </section>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-navy-300">
        &copy; {new Date().getFullYear()} Lumivex Digital Solutions Ltd. All rights reserved.
      </footer>
    </main>
  );
}
