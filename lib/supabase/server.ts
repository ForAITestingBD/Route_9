import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { assertSupabaseConfigured } from "./env";

/**
 * Request-scoped user client. RLS applies, audit actor is `auth.uid()`.
 * Available in Server Components, Server Actions and Route Handlers.
 */
export async function createClient() {
  const { url, key } = assertSupabaseConfigured();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. The proxy refreshes them.
        }
      },
    },
  });
}
