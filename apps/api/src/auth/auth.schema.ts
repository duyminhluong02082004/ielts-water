import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password";

/**
 * ACC-01 wire schemas. Strict, per PLAT-02 §4.3.
 *
 * On the password rule: a length floor and nothing else. No "must contain a
 * digit and a symbol" — composition rules push people towards `Password1!`
 * and away from the long passphrases that are actually stronger, which is why
 * NIST dropped them. Ten characters is the floor; the ceiling exists so a
 * login cannot be used to make the server do unbounded scrypt work.
 */

const EmailSchema = z
  .string()
  .trim()
  .min(3)
  .max(320)
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
    message: "must be an email address",
  });

const PasswordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const RegisterRequestSchema = z
  .object({
    email: EmailSchema,
    password: PasswordSchema,
    displayName: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const LoginRequestSchema = z
  .object({
    email: EmailSchema,
    // Not PasswordSchema: an existing password that predates a rule change
    // must still be presentable. Only the ceiling applies here.
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .strict();

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
