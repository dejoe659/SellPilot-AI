"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import {
  createBusiness,
  forgotPassword,
  resetPassword,
  signIn,
  signUp,
  type FormState,
} from "@/lib/actions/auth";

const initial: FormState = {};

function SubmitButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full py-3">
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

function Field({
  label,
  name,
  type = "text",
  placeholder,
  autoComplete,
  state,
  hint,
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  state: FormState;
  hint?: string;
  required?: boolean;
}) {
  const errors = state.fieldErrors?.[name];
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={!!errors}
        aria-describedby={errors ? `${name}-error` : undefined}
        className={`input ${errors ? "border-red-300 focus:border-red-400 focus:ring-red-100" : ""}`}
      />
      {hint && !errors && <p className="mt-1 text-xs text-navy-400">{hint}</p>}
      {errors && (
        <p id={`${name}-error`} className="mt-1 text-xs font-medium text-red-600">
          {errors[0]}
        </p>
      )}
    </div>
  );
}

function Banner({ state }: { state: FormState }) {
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

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Banner state={state} />
      <input type="hidden" name="next" value={next ?? "/dashboard"} />
      <Field label="Email" name="email" type="email" placeholder="you@business.com" autoComplete="email" state={state} />
      <div>
        <Field label="Password" name="password" type="password" placeholder="Your password" autoComplete="current-password" state={state} />
        <div className="mt-2 text-right">
          <Link href="/forgot-password" className="text-xs font-medium text-electric-600 hover:text-electric-700">
            Forgot password?
          </Link>
        </div>
      </div>
      <SubmitButton>Sign in</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(signUp, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Banner state={state} />
      <Field label="Full name" name="fullName" placeholder="Adaeze Okafor" autoComplete="name" state={state} />
      <Field label="Email" name="email" type="email" placeholder="you@business.com" autoComplete="email" state={state} />
      <Field
        label="Password"
        name="password"
        type="password"
        placeholder="Create a password"
        autoComplete="new-password"
        hint="At least 8 characters, with letters and numbers."
        state={state}
      />
      <Field label="Confirm password" name="confirmPassword" type="password" placeholder="Repeat your password" autoComplete="new-password" state={state} />
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPassword, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Banner state={state} />
      <Field label="Email" name="email" type="email" placeholder="you@business.com" autoComplete="email" state={state} />
      <SubmitButton>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(resetPassword, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Banner state={state} />
      <Field label="New password" name="password" type="password" placeholder="Create a new password" autoComplete="new-password" hint="At least 8 characters, with letters and numbers." state={state} />
      <Field label="Confirm new password" name="confirmPassword" type="password" placeholder="Repeat your password" autoComplete="new-password" state={state} />
      <SubmitButton>Update password</SubmitButton>
    </form>
  );
}

export function OnboardingForm() {
  const [state, action] = useActionState(createBusiness, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Banner state={state} />
      <Field label="Business name" name="name" placeholder="e.g. Ada's Fashion Hub" state={state} />
      <Field label="Business phone" name="phone" type="tel" placeholder="08012345678" autoComplete="tel" state={state} required={false} />
      <Field label="Address" name="address" placeholder="Shop address or city" state={state} required={false} />
      <SubmitButton>Create business &amp; continue</SubmitButton>
    </form>
  );
}
