"use client";

import { useEffect, useRef } from "react";
import { Trash2 } from "lucide-react";
import { addCategory, deleteCategory } from "@/lib/actions/inventory";
import { Banner, SubmitButton } from "@/components/ui/form";
import { ActionForm } from "@/components/ui/action-form";
import { useServerForm } from "@/components/ui/use-server-form";

export function CategoryManager({ categories }: { categories: { id: string; name: string; count: number }[] }) {
  const { state, onSubmit, busy } = useServerForm(addCategory);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <div className="card p-5">
      <h2 className="font-semibold text-navy-950">Categories</h2>
      <form ref={formRef} onSubmit={onSubmit} className="mt-3 flex gap-2" noValidate>
        <input name="name" className="input" placeholder="New category" maxLength={80} aria-label="New category name" />
        <SubmitButton disabled={busy} className="shrink-0 px-4 py-2.5">Add</SubmitButton>
      </form>
      <div className="mt-3">
        <Banner state={state.fieldErrors?.name ? { error: state.fieldErrors.name[0] } : state} />
      </div>
      {categories.length === 0 ? (
        <p className="mt-4 text-sm text-navy-400">No categories yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-navy-50">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 truncate font-medium text-navy-800">
                {c.name} <span className="font-normal text-navy-400">({c.count})</span>
              </span>
              <ActionForm
                action={deleteCategory}
                fields={{ id: c.id }}
                confirmText={`Delete the category "${c.name}"? Its products will become uncategorised.`}
                buttonClassName="rounded-lg p-1.5 text-navy-300 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-label={`Delete category ${c.name}`} />
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
