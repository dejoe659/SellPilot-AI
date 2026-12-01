import { z } from "zod";

/** "12,500.5" -> 12500.5 (rounded to kobo). Rejects blanks, text and negatives. */
export const money = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}`)
    .transform((v) => Number(v.replace(/,/g, "")))
    .pipe(
      z
        .number({ invalid_type_error: "Enter a valid amount" })
        .min(0, "Cannot be negative")
        .max(1_000_000_000, "Amount is too large")
        .transform((n) => Math.round(n * 100) / 100),
    );

export const wholeNumber = (label: string, max = 1_000_000) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}`)
    .transform((v) => Number(v.replace(/,/g, "")))
    .pipe(z.number({ invalid_type_error: "Enter a whole number" }).int("Enter a whole number").min(0, "Cannot be negative").max(max, "Number is too large"));

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .optional()
    .transform((v) => (v ? v : null));

export const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.string().uuid("Invalid selection").nullable());

export const uuid = z.string().uuid();

/** Nigerian mobile numbers: 0801..., 0701..., 0901... or +234... */
export const nigerianPhone = z
  .string()
  .trim()
  .regex(/^(\+234|0)[789][01]\d{8}$/, "Enter a valid Nigerian phone number")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));

export const num = (value: unknown) => Number(value ?? 0);
