import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getSupabaseConfig } from "@/lib/supabase/env";

const KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;

const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("getSupabaseConfig", () => {
  it("reads and trims the new publishable key", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = " https://example.supabase.co ";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = " sb_publishable_x ";

    expect(getSupabaseConfig()).toEqual({
      url: "https://example.supabase.co",
      key: "sb_publishable_x",
      configured: true,
    });
  });

  it("falls back to the legacy anon key when the publishable key is empty", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "legacy-anon";

    expect(getSupabaseConfig().key).toBe("legacy-anon");
  });

  it("treats a whitespace-only publishable key as unset", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "   ";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "legacy-anon";

    expect(getSupabaseConfig().key).toBe("legacy-anon");
  });

  it("is unconfigured without a URL or a key", () => {
    expect(getSupabaseConfig()).toEqual({ url: "", key: "", configured: false });

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    expect(getSupabaseConfig().configured).toBe(false);

    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "key";
    expect(getSupabaseConfig().configured).toBe(true);
  });
});
