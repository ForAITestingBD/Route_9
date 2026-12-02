import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

/**
 * Liveness probe for Docker/Caddy and the keep-alive workflow.
 * Pings Supabase Auth only; never returns keys, project refs, coordinates or PII.
 */
export async function GET() {
  const config = getSupabaseConfig();
  let supabase: "ok" | "degraded" | "unreachable" | "not_configured" = "not_configured";

  if (config.configured) {
    supabase = "unreachable";
    try {
      const response = await fetch(`${config.url.replace(/\/$/, "")}/auth/v1/health`, {
        headers: { apikey: config.key },
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });
      supabase = response.ok ? "ok" : "degraded";
    } catch {
      supabase = "unreachable";
    }
  }

  const healthy = supabase === "ok" || supabase === "not_configured";
  return NextResponse.json(
    {
      ok: healthy,
      status: healthy ? "ok" : "degraded",
      supabase,
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      headers: { "cache-control": "no-store" },
    },
  );
}
