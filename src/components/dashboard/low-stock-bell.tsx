"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { DATA_CHANGED_EVENT } from "@/components/ui/use-action-result";

/**
 * Low-stock alert. It lives in the header (which is not re-rendered on page changes), so it
 * fetches its own count: on load, on every navigation, and after any data change.
 */
export function LowStockBell() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/low-stock", { cache: "no-store" });
      if (res.ok) setCount((await res.json()).count ?? 0);
    } catch {
      /* the bell is a convenience; ignore network errors */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [pathname, load]);

  useEffect(() => {
    // Small delay so the database write is committed before we count.
    const onChange = () => setTimeout(load, 150);
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange);
  }, [load]);

  const label = count > 0 ? `${count} products need restocking` : "No low-stock alerts";
  return (
    <Link href="/dashboard/inventory?filter=low" className="relative rounded-xl p-2.5 text-navy-600 transition hover:bg-navy-50" aria-label={label} title={label}>
      <Bell className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
