import Link from "next/link";
import { Logo } from "@/components/logo";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-electric-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-electric-700/20 blur-3xl" />
        <Link href="/" className="relative">
          <Logo light />
        </Link>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Run Your Business <span className="text-electric-400">Smarter.</span>
          </h2>
          <p className="mt-4 text-navy-200">
            Sales, inventory, customers, expenses and invoices - with an AI assistant that understands your numbers.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-navy-100">
            {["Track real profit, not guesses", "Never miss a low-stock item", "Know exactly who owes you"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-electric-500/20 text-electric-300">&#10003;</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-navy-300">by Lumivex Digital Solutions Ltd</p>
      </aside>

      <section className="flex items-center justify-center px-5 py-12">
        <div className="animate-fade-up w-full max-w-md">
          <Link href="/" className="mb-8 inline-block lg:hidden">
            <Logo />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-navy-950">{title}</h1>
          <p className="mb-7 mt-1.5 text-sm text-navy-500">{subtitle}</p>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-navy-500">{footer}</div>}
        </div>
      </section>
    </main>
  );
}
