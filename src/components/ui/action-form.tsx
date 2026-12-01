"use client";

import type { FormState } from "@/lib/actions/auth";
import { useServerForm } from "@/components/ui/use-server-form";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * A small form around one server action (archive, cancel, delete, sign out...).
 * `fields` become hidden inputs; errors are shown under the button.
 */
export function ActionForm({
  action,
  fields = {},
  className,
  buttonClassName,
  confirmText,
  children,
}: {
  action: Action;
  fields?: Record<string, string>;
  className?: string;
  buttonClassName?: string;
  confirmText?: string;
  children: React.ReactNode;
}) {
  const { state, onSubmit, busy } = useServerForm(action, confirmText);

  return (
    <form onSubmit={onSubmit} className={className}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={busy} className={buttonClassName}>
        {children}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
