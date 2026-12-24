import { z } from "zod";

const email = z.string().trim().max(254).toLowerCase().pipe(z.email());
const password = z.string().min(1).max(128);

export const signInSchema = z.strictObject({ email, password });

export const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ().-]{5,30}$/)
    .refine(
      (value) => value.replace(/\D/g, "").length >= 6,
      "Enter a phone number with at least six digits.",
    )
    .optional(),
  password: password.min(8),
});
