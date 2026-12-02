import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { assertSupabaseConfigured } from "./env";

let client: SupabaseClient<Database> | undefined;

/** Browser singleton. Call only from client components/effects. */
export function getBrowserSupabase(): SupabaseClient<Database> {
  if (!client) {
    const { url, key } = assertSupabaseConfigured();
    client = createBrowserClient<Database>(url, key);
  }
  return client;
}
