import "server-only";

import type { AppRole } from "@/types/database";

export type DemoRole = AppRole | "tracker";

export type DemoAccount = {
  code: string;
  role: DemoRole;
};

/**
 * Fake accounts created by supabase/seed.demo.sql. Kept on the server so the demo password is not
 * bundled into the production client. The login page only passes these to the form in dev.
 */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { code: "APL1000", role: "super_admin" },
  { code: "APL1001", role: "transport_admin" },
  { code: "APL2001", role: "driver" },
  { code: "APL3001", role: "employee" },
  { code: "APL3002", role: "employee" },
  { code: "APL3003", role: "employee" },
  { code: "APL3004", role: "tracker" },
];

export const DEMO_PASSWORD = "DemoPass123!";
