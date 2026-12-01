"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { FormState } from "@/lib/actions/auth";

/** Fired after any change so widgets that live outside the page (e.g. the low-stock bell) can refetch. */
export const DATA_CHANGED_EVENT = "sp:data-changed";

/**
 * Applies the result of a server action on the client: navigate (`redirectTo`) or re-fetch the
 * current page (`refresh`). Returns `true` while navigating so forms can stay disabled and a
 * double-click cannot submit twice (e.g. record the same sale twice).
 */
export function useActionResult(state: FormState) {
  const router = useRouter();
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    if (state.redirectTo) {
      setNavigating(true);
      router.push(state.redirectTo);
      window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
    } else if (state.refresh) {
      router.refresh();
      window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
    }
  }, [state, router]);

  return navigating;
}
