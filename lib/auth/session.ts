import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/env";
import { homePathForRole } from "@/lib/permissions/roles";
import type { AppRole, ProfileRow } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const LOCALES = ["en", "bn"] as const;
export type Locale = (typeof LOCALES)[number];

export function safeLocale(value: string | undefined): Locale {
  return value === "bn" ? "bn" : "en";
}

export function localePath(locale: string, path: string): string {
  return `/${safeLocale(locale)}${path.startsWith("/") ? path : `/${path}`}`;
}

export type SessionContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
  profile: ProfileRow;
};

export type MaybeSession = {
  supabase: SupabaseClient<Database> | null;
  userId: string | null;
  profile: ProfileRow | null;
  configured: boolean;
};

/**
 * Verified session + profile. Returns nulls instead of redirecting so pages can render a
 * configuration message when Supabase is not set up yet.
 */
export async function getSessionProfile(): Promise<MaybeSession> {
  if (!getSupabaseConfig().configured) {
    return { supabase: null, userId: null, profile: null, configured: false };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) {
    return { supabase, userId: null, profile: null, configured: true };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  return { supabase, userId, profile: profile ?? null, configured: true };
}

/** Authenticated user with a profile. Redirects otherwise. */
export async function requireSession(locale: string): Promise<SessionContext> {
  const session = await getSessionProfile();

  if (!session.configured) {
    redirect(localePath(locale, "/login?error=config"));
  }
  if (!session.supabase || !session.userId) {
    redirect(localePath(locale, "/login"));
  }
  if (!session.profile) {
    await session.supabase.auth.signOut();
    redirect(localePath(locale, "/login?error=no_profile"));
  }
  if (!session.profile.is_active) {
    await session.supabase.auth.signOut();
    redirect(localePath(locale, "/login?error=inactive"));
  }

  return {
    supabase: session.supabase,
    userId: session.userId,
    profile: session.profile,
  };
}

/** Session + role gate + forced password change. Use in every protected layout/action. */
export async function requireRole(
  locale: string,
  roles: AppRole[],
): Promise<SessionContext> {
  const session = await requireSession(locale);
  const { profile } = session;

  if (profile.must_change_password) {
    redirect(localePath(locale, "/change-password"));
  }

  if (!roles.includes(profile.role)) {
    redirect(localePath(locale, homePathForRole(profile.role)));
  }

  return session;
}

export async function redirectToHome(locale: string, role: AppRole | null | undefined) {
  redirect(localePath(locale, homePathForRole(role)));
}
