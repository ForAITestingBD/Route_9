"use server";

import type { Json } from "@/types/database";
import {
  dbErrorKey,
  fail,
  formBoolean,
  formList,
  formNumber,
  formString,
  revalidateAdmin,
  requireAdminAction,
  saved,
} from "@/lib/actions/admin/shared";

/** Only a super admin can write `app_settings`, enforced by RLS as well as this check. */
export async function saveSettingsAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  if (session.profile.role !== "super_admin") fail(locale, "/settings", "unauthorized");

  const entries: Array<{ key: string; value: Json }> = [];
  const days = formList(formData, "working_days")
    .map(Number)
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7);
  if (days.length === 0) fail(locale, "/settings", "invalidInput");
  entries.push({ key: "working_days", value: [...new Set(days)].sort((a, b) => a - b) });

  const numeric: Array<{ key: string; min: number; max: number; integer?: boolean }> = [
    { key: "delay_threshold_min", min: 0, max: 120, integer: true },
    { key: "traffic_factor", min: 0.5, max: 3 },
    { key: "breadcrumb_retention_days", min: 1, max: 365, integer: true },
    { key: "gps_lost_alert_min", min: 1, max: 120, integer: true },
    { key: "stale_trip_hours", min: 1, max: 48, integer: true },
    { key: "moving_interval_ms", min: 3000, max: 120000, integer: true },
    { key: "stationary_interval_ms", min: 5000, max: 300000, integer: true },
  ];

  for (const item of numeric) {
    const value = formNumber(formData, item.key);
    if (value === null || value < item.min || value > item.max) {
      fail(locale, "/settings", "invalidInput");
    }
    entries.push({ key: item.key, value: item.integer ? Math.round(value) : value });
  }

  entries.push({ key: "manifest_show_phone", value: formBoolean(formData, "manifest_show_phone") });

  const { error } = await session.supabase.from("app_settings").upsert(
    entries.map((entry) => ({
      key: entry.key,
      value: entry.value,
      updated_by: session.userId,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: "key" },
  );
  if (error) fail(locale, "/settings", dbErrorKey(error.message));

  revalidateAdmin(["/settings", "/", "/tracking", "/reports"]);
  saved(locale, "/settings");
}

export async function saveDriverDetailsAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const profileId = formString(formData, "profile_id");
  const license = formString(formData, "license_number");
  const expiry = formString(formData, "license_expiry");
  const emergency = formString(formData, "emergency_contact");

  if (!/^[0-9a-fA-F-]{36}$/.test(profileId)) fail(locale, "/employees", "notFound");
  if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) fail(locale, `/employees/${profileId}`, "invalidInput");

  const { error } = await session.supabase.from("drivers").upsert(
    {
      profile_id: profileId,
      license_number: license || null,
      license_expiry: expiry || null,
      emergency_contact: emergency || null,
    },
    { onConflict: "profile_id" },
  );
  if (error) fail(locale, `/employees/${profileId}`, dbErrorKey(error.message));

  revalidateAdmin(["/employees", `/employees/${profileId}`]);
  saved(locale, `/employees/${profileId}`);
}
