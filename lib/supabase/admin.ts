import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { assertSupabaseConfigured } from "./env";

/**
 * Service-role client. Bypasses RLS — use ONLY for `auth.admin.*`, provisioning and
 * background jobs, after an explicit `requireRole()` check. Never import in a client bundle.
 */
export function createAdminClient() {
  const { url } = assertSupabaseConfigured();
  // `||` so an empty new-style variable does not shadow the legacy one; trim stray spaces.
  const secret =
    (process.env.SUPABASE_SECRET_KEY ?? "").trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim() ||
    "";

  if (!secret) {
    throw new Error(
      "SUPABASE_SECRET_KEY is not set. Account provisioning and password resets are unavailable.",
    );
  }

  return createSupabaseClient<Database>(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function isAdminClientConfigured(): boolean {
  return Boolean(
    (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
  );
}
