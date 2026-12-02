/**
 * Public Supabase configuration. Safe to import anywhere.
 * Never add the secret/service-role key here.
 */
export function getSupabaseConfig() {
  // Use `||`, not `??`: an empty legacy variable in .env.local must not shadow the new one
  // (and vice versa). Trim each candidate so a whitespace-only value counts as unset.
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const key =
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim() ||
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim() ||
    "";
  return { url, key, configured: Boolean(url && key) };
}

export function assertSupabaseConfigured() {
  const config = getSupabaseConfig();
  if (!config.configured) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
    );
  }
  return config;
}
