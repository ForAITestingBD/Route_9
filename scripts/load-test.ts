/**
 * Dev/staging load test for the read paths used by the dashboards.
 *
 *   LOAD_EMPLOYEE=ADMIN001 LOAD_PASSWORD='…' pnpm loadtest
 *
 * Env: LOAD_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL, LOAD_SUPABASE_PUBLISHABLE_KEY /
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, LOAD_EMPLOYEE, LOAD_PASSWORD, LOAD_REQUESTS (default 60),
 * LOAD_CONCURRENCY (default 6), LOAD_RPC (default get_admin_live_trips), EMPLOYEE_LOGIN_EMAIL_DOMAIN.
 *
 * Do not run against production during working hours. Reads are scope-filtered by RLS, which is
 * exactly what this exercises (unlike a raw database benchmark).
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const url = process.env.LOAD_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const key =
  process.env.LOAD_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";
const employeeCode = process.env.LOAD_EMPLOYEE || "";
const password = process.env.LOAD_PASSWORD || "";
const domain = process.env.EMPLOYEE_LOGIN_EMAIL_DOMAIN || "";
const requests = Math.max(1, Number(process.env.LOAD_REQUESTS || 60));
const concurrency = Math.max(1, Number(process.env.LOAD_CONCURRENCY || 6));
const rpcName = (process.env.LOAD_RPC || "get_admin_live_trips") as
  | "get_admin_live_trips"
  | "get_my_today"
  | "get_my_driver_trips";

if (!url || !key) {
  console.error("✖ Set LOAD_SUPABASE_URL and LOAD_SUPABASE_PUBLISHABLE_KEY.");
  process.exit(1);
}
if (!employeeCode || !password || !domain) {
  console.error("✖ Set LOAD_EMPLOYEE, LOAD_PASSWORD and EMPLOYEE_LOGIN_EMAIL_DOMAIN.");
  process.exit(1);
}

const email = `${employeeCode.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "")}@${domain
  .trim()
  .toLowerCase()}`;

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Result = { ok: boolean; ms: number; error?: string };

async function warm() {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error(`✖ login failed: ${error.message}`);
    process.exit(1);
  }
  const { error: rpcError } = await supabase.rpc(rpcName as never);
  if (rpcError) {
    console.error(`✖ warm-up ${rpcName} failed: ${rpcError.message}`);
    process.exit(1);
  }
  console.log(`✓ authenticated ${employeeCode}; warm-up ok`);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

async function one(): Promise<Result> {
  const start = performance.now();
  try {
    const { error } = await supabase.rpc(rpcName as never);
    const ms = performance.now() - start;
    return error ? { ok: false, ms, error: error.message } : { ok: true, ms };
  } catch (error) {
    return {
      ok: false,
      ms: performance.now() - start,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main() {
  console.log(`→ ${requests} × ${rpcName} with concurrency ${concurrency}`);
  await warm();

  const results: Result[] = [];
  let cursor = 0;
  const started = performance.now();

  async function worker() {
    while (cursor < requests) {
      const index = cursor;
      cursor += 1;
      results[index] = await one();
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, requests) }, () => worker()));
  const duration = (performance.now() - started) / 1000;
  const ok = results.filter((result) => result.ok);
  const failed = results.filter((result) => !result.ok);
  const times = ok.map((result) => result.ms);

  console.log("");
  console.log(`requests     ${results.length}`);
  console.log(`success      ${ok.length}`);
  console.log(`failed       ${failed.length}`);
  console.log(`wall time    ${duration.toFixed(2)} s`);
  console.log(`throughput   ${(results.length / Math.max(0.001, duration)).toFixed(2)} req/s`);
  console.log(`p50          ${percentile(times, 50).toFixed(0)} ms`);
  console.log(`p95          ${percentile(times, 95).toFixed(0)} ms`);
  console.log(`p99          ${percentile(times, 99).toFixed(0)} ms`);

  if (failed.length > 0) {
    const counts = new Map<string, number>();
    for (const result of failed) {
      counts.set(result.error ?? "unknown", (counts.get(result.error ?? "unknown") ?? 0) + 1);
    }
    console.log("\nfailures:");
    for (const [message, count] of counts) console.log(`  ${count} × ${message}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
