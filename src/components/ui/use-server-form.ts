"use client";

import { startTransition, useActionState } from "react";
import type { FormEvent } from "react";
import type { FormState } from "@/lib/actions/auth";
import { useActionResult } from "@/components/ui/use-action-result";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * Shared wiring for every form that calls a server action.
 *
 * We submit through `onSubmit` instead of `<form action={fn}>` on purpose: React 19 automatically
 * RESETS uncontrolled fields after a form action finishes, which would erase what the user typed
 * whenever the server reports a validation error. Dispatching manually keeps their input.
 *
 * `busy` is true while the request is running and while navigating after success, so the submit
 * button stays disabled and a double click cannot submit twice.
 */
export function useServerForm(action: Action, confirmText?: string) {
  const [state, dispatch, pending] = useActionState(action, {} as FormState);
  const navigating = useActionResult(state);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || navigating) return;
    if (confirmText && !window.confirm(confirmText)) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  };

  return { state, onSubmit, busy: pending || navigating };
}
