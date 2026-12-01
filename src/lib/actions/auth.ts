"use server";

import { z } from "zod";
import { getPool, pgErrorCode, withUser } from "@/lib/db";
import { generateToken, hashPassword, hashToken, verifyDummy, verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession, getSessionUser } from "@/lib/auth/session";
import { sendPasswordResetEmail } from "@/lib/email";

/**
 * Server actions return this small result instead of redirecting or revalidating.
 * Those make the action response carry a re-rendered page tree, and in testing the browser
 * intermittently hung (~3% of clicks) when applying such a response. The client hook
 * `useActionResult` performs the navigation / refresh itself with an ordinary page fetch.
 */
export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  redirectTo?: string;
  refresh?: boolean;
};

const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

/** Only allow same-site relative redirects (prevents open-redirect abuse). */
function safeNext(value: FormDataEntryValue | null, fallback = "/dashboard") {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({
      fullName: z.string().trim().min(2, "Enter your full name").max(80),
      email,
      password,
      confirmPassword: z.string(),
    })
    .refine((v) => v.password === v.confirmPassword, {
      path: ["confirmPassword"],
      message: "Passwords do not match",
    })
    .safeParse(Object.fromEntries(formData));

  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  let userId: string;
  try {
    const { rows } = await getPool().query("select auth_register($1, $2, $3) as id", [
      parsed.data.email,
      parsed.data.fullName,
      await hashPassword(parsed.data.password),
    ]);
    userId = rows[0].id;
  } catch (error) {
    if (pgErrorCode(error) === "23505") return { error: "An account with this email already exists. Try signing in." };
    console.error("signUp failed", error);
    return { error: "Something went wrong. Please try again." };
  }

  await createSession(userId);
  return { redirectTo: "/onboarding" };
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password").max(128) })
    .safeParse(Object.fromEntries(formData));

  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const pool = getPool();
  const { rows } = await pool.query<{ id: string; password_hash: string; locked_until: Date | null }>(
    "select * from auth_find_credentials($1)",
    [parsed.data.email],
  );
  const account = rows[0];

  if (!account) {
    await verifyDummy(parsed.data.password); // keep timing similar for unknown emails
    return { error: "Incorrect email or password." };
  }
  if (account.locked_until && account.locked_until > new Date()) {
    return { error: "Too many failed attempts. Please wait 15 minutes or reset your password." };
  }

  const ok = await verifyPassword(parsed.data.password, account.password_hash);
  await pool.query("select auth_record_login($1, $2)", [account.id, ok]);
  if (!ok) return { error: "Incorrect email or password." };

  await createSession(account.id);
  return { redirectTo: safeNext(formData.get("next")) };
}

export async function forgotPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.object({ email }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const token = generateToken();
  const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  try {
    const { rows } = await getPool().query("select auth_create_reset($1, $2, $3) as found", [
      parsed.data.email,
      hashToken(token),
      expires,
    ]);
    if (rows[0]?.found) {
      await sendPasswordResetEmail(parsed.data.email, `${siteUrl()}/reset-password?token=${token}`);
    }
  } catch (error) {
    console.error("forgotPassword failed", error);
  }

  // Same response whether or not the account exists (prevents account enumeration).
  return { success: "If an account exists for that email, a reset link is on its way." };
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ token: z.string().min(20).max(200), password, confirmPassword: z.string() })
    .refine((v) => v.password === v.confirmPassword, {
      path: ["confirmPassword"],
      message: "Passwords do not match",
    })
    .safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    if (fieldErrors.token) return { error: "This reset link is invalid. Request a new one." };
    return { fieldErrors };
  }

  const { rows } = await getPool().query("select auth_consume_reset($1, $2) as user_id", [
    hashToken(parsed.data.token),
    await hashPassword(parsed.data.password),
  ]);
  const userId = rows[0]?.user_id as string | null;
  if (!userId) return { error: "This reset link has expired or was already used. Request a new one." };

  await createSession(userId);
  return { redirectTo: "/dashboard" };
}

export async function createBusiness(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { redirectTo: "/login" };

  const parsed = z
    .object({
      name: z.string().trim().min(2, "Business name must be at least 2 characters").max(120),
      phone: z
        .string()
        .trim()
        .regex(/^(\+234|0)[789][01]\d{8}$/, "Enter a valid Nigerian phone number")
        .optional()
        .or(z.literal("")),
      address: z.string().trim().max(240).optional(),
    })
    .safeParse(Object.fromEntries(formData));

  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  try {
    await withUser(user.id, (db) =>
      db.query("select create_business($1, $2, $3)", [
        parsed.data.name,
        parsed.data.phone || null,
        parsed.data.address || null,
      ]),
    );
  } catch (error) {
    console.error("createBusiness failed", error);
    return { error: "We couldn't create your business. Please try again." };
  }

  return { redirectTo: "/dashboard" };
}

export async function signOut(_prev: FormState, _formData: FormData): Promise<FormState> {
  await destroySession();
  return { redirectTo: "/login" };
}
