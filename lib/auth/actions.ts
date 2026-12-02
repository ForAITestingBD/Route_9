"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/env";
import { employeeCodeToEmail } from "@/lib/auth/employee-email";
import { checkRateLimit, clearRateLimit } from "@/lib/auth/rate-limit";
import { localePath, safeLocale } from "@/lib/auth/session";
import { homePathForRole } from "@/lib/permissions/roles";
import { changePasswordSchema, loginSchema } from "@/lib/validation/auth";

export type AuthState = {
  error?: "invalid" | "inactive" | "config" | "rate" | "generic" | "mismatch" | "short" | "no_profile";
  ok?: boolean;
};

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid" };

  if (!getSupabaseConfig().configured) return { error: "config" };

  const { employeeCode, password } = parsed.data;
  const locale = safeLocale(parsed.data.locale);

  let email: string;
  try {
    email = employeeCodeToEmail(employeeCode);
  } catch {
    return { error: "config" };
  }

  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limitKey = `${ip}:${email}`;
  if (!checkRateLimit(limitKey)) return { error: "rate" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user) return { error: "invalid" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active, must_change_password")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile) {
    await supabase.auth.signOut();
    return { error: "no_profile" };
  }
  if (!profile.is_active) {
    await supabase.auth.signOut();
    return { error: "inactive" };
  }

  clearRateLimit(limitKey);

  if (profile.must_change_password) {
    redirect(localePath(locale, "/change-password"));
  }

  redirect(localePath(locale, homePathForRole(profile.role)));
}

export async function changePasswordAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const tooShort = parsed.error.issues.some((issue) => issue.message.includes("8"));
    return { error: tooShort ? "short" : "mismatch" };
  }

  const locale = safeLocale(parsed.data.locale);
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return { error: "invalid" };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "generic" };

  const { error: rpcError } = await supabase.rpc("mark_password_changed");
  if (rpcError) return { error: "generic" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: "inactive" };
  }

  redirect(localePath(locale, homePathForRole(profile.role)));
}

export async function signOutAction(formData: FormData) {
  const locale = safeLocale(String(formData.get("locale") ?? "en"));
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(localePath(locale, "/login"));
}
