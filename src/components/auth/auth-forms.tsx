"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createBusiness, forgotPassword, resetPassword, signIn, signUp, type FormState } from "@/lib/actions/auth";
import { Banner, Field, SubmitButton } from "@/components/ui/form";

const initial: FormState = {};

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

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPassword, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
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
