import "server-only";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSession, localePath, type SessionContext } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";

export async function requireAdminAction(locale: string): Promise<SessionContext> {
  const session = await requireSession(locale);
  if (!isAdminRole(session.profile.role)) {
    redirect(localePath(locale, "/"));
  }
  return session;
}

export function adminPath(locale: string, path: string): string {
  return localePath(locale, `/admin${path}`);
}

export function backTo(
  locale: string,
  path: string,
  params: Record<string, string> = {},
): never {
  const query = new URLSearchParams(params).toString();
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${adminPath(locale, path)}${query ? `${separator}${query}` : ""}`);
}

export function fail(locale: string, path: string, error: string): never {
  return backTo(locale, path, { error });
}

export function saved(locale: string, path: string, extra: Record<string, string> = {}): never {
  return backTo(locale, path, { saved: "1", ...extra });
}

export function revalidateAdmin(paths: string[]): void {
  for (const path of paths) revalidatePath(`/[locale]/admin${path}`);
}

/** Map Postgres error text to a translation key under `errors`. */
export function dbErrorKey(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("duplicate key") || text.includes("already allocated")) return "duplicateCode";
  if (text.includes("capacity")) return "capacityExceeded";
  if (text.includes("blocked")) return "blockedSeat";
  if (text.includes("permission denied") || text.includes("not allowed")) return "unauthorized";
  if (text.includes("invalid input") || text.includes("violates check")) return "invalidInput";
  if (text.includes("not found")) return "notFound";
  return "generic";
}

export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function formOptional(formData: FormData, key: string): string | null {
  const value = formString(formData, key);
  return value.length > 0 ? value : null;
}

export function formNumber(formData: FormData, key: string, fallback: number | null = null): number | null {
  const raw = formString(formData, key);
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

export function formBoolean(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

export function formList(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);
}

export function isUuid(value: string | null): value is string {
  return Boolean(
    value &&
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(value),
  );
}
