import { z } from "zod";

export const loginSchema = z.object({
  locale: z.enum(["en", "bn"]).default("en"),
  employeeCode: z
    .string()
    .trim()
    .min(2, "Employee ID is required")
    .max(32, "Employee ID is too long")
    .regex(/^[A-Za-z0-9._-]+$/, "Invalid Employee ID"),
  password: z.string().min(1, "Password is required").max(200),
});

export const changePasswordSchema = z
  .object({
    locale: z.enum(["en", "bn"]).default("en"),
    password: z.string().min(8, "Use at least 8 characters").max(200),
    confirmPassword: z.string().min(8).max(200),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const profileUpdateSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(24)
    .regex(/^[+0-9 ()-]*$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  preferred_language: z.enum(["en", "bn"]),
});
