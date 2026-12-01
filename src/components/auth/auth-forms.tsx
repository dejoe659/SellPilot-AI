"use client";

import Link from "next/link";
import { createBusiness, forgotPassword, resetPassword, signIn, signUp } from "@/lib/actions/auth";
import { Banner, Field, SubmitButton } from "@/components/ui/form";
import { useServerForm } from "@/components/ui/use-server-form";

export function LoginForm({ next }: { next?: string }) {
  const { state, onSubmit, busy } = useServerForm(signIn);
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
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
      <SubmitButton disabled={busy}>Sign in</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const { state, onSubmit, busy } = useServerForm(signUp);
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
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
      <SubmitButton disabled={busy}>Create account</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const { state, onSubmit, busy } = useServerForm(forgotPassword);
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Banner state={state} />
      <Field label="Email" name="email" type="email" placeholder="you@business.com" autoComplete="email" state={state} />
      <SubmitButton disabled={busy}>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { state, onSubmit, busy } = useServerForm(resetPassword);
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Banner state={state} />
      {state.error && (
        <p className="text-sm">
          <Link href="/forgot-password" className="font-semibold text-electric-600 hover:text-electric-700">
            Request a new reset link
          </Link>
        </p>
      )}
      <input type="hidden" name="token" value={token} />
      <Field label="New password" name="password" type="password" placeholder="Create a new password" autoComplete="new-password" hint="At least 8 characters, with letters and numbers." state={state} />
      <Field label="Confirm new password" name="confirmPassword" type="password" placeholder="Repeat your password" autoComplete="new-password" state={state} />
      <SubmitButton disabled={busy}>Update password</SubmitButton>
    </form>
  );
}

export function OnboardingForm() {
  const { state, onSubmit, busy } = useServerForm(createBusiness);
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Banner state={state} />
      <Field label="Business name" name="name" placeholder="e.g. Ada's Fashion Hub" state={state} />
      <Field label="Business phone" name="phone" type="tel" placeholder="08012345678" autoComplete="tel" state={state} required={false} />
      <Field label="Address" name="address" placeholder="Shop address or city" state={state} required={false} />
      <SubmitButton disabled={busy}>Create business &amp; continue</SubmitButton>
    </form>
  );
}
