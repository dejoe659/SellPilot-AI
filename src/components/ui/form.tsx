"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type FormStateLike = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export function SubmitButton({ children, className, disabled = false }: { children: React.ReactNode; className?: string; disabled?: boolean }) {
  return (
    <button type="submit" disabled={disabled} className={cn("btn-primary", className ?? "w-full py-3")}>
      {disabled && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

type Common = {
  label: string;
  name: string;
  state: FormStateLike;
  hint?: string;
  required?: boolean;
};

function Wrap({ label, name, state, hint, children }: Common & { children: React.ReactNode }) {
  const errors = state.fieldErrors?.[name];
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
      </label>
      {children}
      {hint && !errors && <p className="mt-1 text-xs text-navy-400">{hint}</p>}
      {errors && (
        <p id={`${name}-error`} className="mt-1 text-xs font-medium text-red-600">
          {errors[0]}
        </p>
      )}
    </div>
  );
}

const errClass = "border-red-300 focus:border-red-400 focus:ring-red-100";

export function Field({
  label,
  name,
  state,
  hint,
  required = true,
  type = "text",
  placeholder,
  autoComplete,
  defaultValue,
  step,
  min,
  max,
  list,
  maxLength,
  inputMode,
}: Common & {
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  defaultValue?: string | number | null;
  step?: string;
  min?: string;
  max?: string;
  list?: string;
  maxLength?: number;
  inputMode?: "numeric" | "decimal" | "tel" | "email" | "text";
}) {
  const errors = state.fieldErrors?.[name];
  return (
    <Wrap label={label} name={name} state={state} hint={hint}>
      <input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        defaultValue={defaultValue ?? undefined}
        step={step}
        min={min}
        max={max}
        list={list}
        maxLength={maxLength}
        inputMode={inputMode}
        aria-invalid={!!errors}
        aria-describedby={errors ? `${name}-error` : undefined}
        className={cn("input", errors && errClass)}
      />
    </Wrap>
  );
}

export function SelectField({
  label,
  name,
  state,
  hint,
  options,
  defaultValue,
  required = false,
}: Common & { options: { value: string; label: string }[]; defaultValue?: string | null }) {
  const errors = state.fieldErrors?.[name];
  return (
    <Wrap label={label} name={name} state={state} hint={hint}>
      <select
        id={name}
        name={name}
        required={required}
        defaultValue={defaultValue ?? ""}
        aria-invalid={!!errors}
        className={cn("input", errors && errClass)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Wrap>
  );
}

export function TextareaField({
  label,
  name,
  state,
  hint,
  defaultValue,
  placeholder,
}: Common & { defaultValue?: string | null; placeholder?: string }) {
  const errors = state.fieldErrors?.[name];
  return (
    <Wrap label={label} name={name} state={state} hint={hint}>
      <textarea
        id={name}
        name={name}
        rows={3}
        placeholder={placeholder}
        defaultValue={defaultValue ?? undefined}
        aria-invalid={!!errors}
        className={cn("input resize-y", errors && errClass)}
      />
    </Wrap>
  );
}

export function Banner({ state }: { state: FormStateLike }) {
  if (state.error) {
    return (
      <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        {state.error}
      </div>
    );
  }
  if (state.success) {
    return (
      <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-700">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        {state.success}
      </div>
    );
  }
  return null;
}
