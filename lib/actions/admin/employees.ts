"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { employeeCodeToEmail } from "@/lib/auth/employee-email";
import { dbErrorKey, fail, formOptional, formString, isUuid, requireAdminAction, saved } from "@/lib/actions/admin/shared";
import type { AppRole } from "@/types/database";

export type CredentialRow = { employeeCode: string; fullName: string; password: string };
export type EmployeeActionResult = {
  ok?: boolean;
  error?: string;
  credentials?: CredentialRow;
};
export type ImportRowResult = {
  row: number;
  employeeCode: string;
  fullName: string;
  status: "ok" | "error";
  action?: "create" | "update";
  error?: string;
};
export type ImportResult = {
  ok?: boolean;
  error?: string;
  rows?: ImportRowResult[];
  canImport?: boolean;
};

const ROLES: AppRole[] = ["employee", "driver", "transport_admin", "super_admin"];

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#";
  const bytes = randomBytes(18);
  let password = "";
  for (let index = 0; index < 14; index += 1) {
    password += alphabet[bytes[index] % alphabet.length];
  }
  return `${password}9aA!`;
}

function cleanCode(value: string): string {
  return value.trim().toUpperCase();
}

async function profileIdForCode(code: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id").eq("employee_code", code).maybeSingle();
  return data?.id ?? null;
}

// ── single employee ──────────────────────────────────────────────────────────

export async function createEmployeeAction(
  _prev: EmployeeActionResult,
  formData: FormData,
): Promise<EmployeeActionResult> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);

  if (!isAdminClientConfigured()) return { error: "noSecretKey" };

  const employeeCode = cleanCode(formString(formData, "employee_code"));
  const fullName = formString(formData, "full_name");
  const role = (formString(formData, "role") || "employee") as AppRole;
  const homeOfficeId = formOptional(formData, "home_office_id");

  if (employeeCode.length < 2 || employeeCode.length > 32 || fullName.length < 2) {
    return { error: "invalidInput" };
  }
  if (!ROLES.includes(role)) return { error: "invalidInput" };
  if (role !== "employee" && session.profile.role !== "super_admin") {
    return { error: "unauthorized" };
  }
  if (homeOfficeId && !isUuid(homeOfficeId)) return { error: "invalidInput" };

  let email: string;
  try {
    email = employeeCodeToEmail(employeeCode);
  } catch {
    return { error: "configMissing" };
  }

  if (await profileIdForCode(employeeCode)) return { error: "duplicateEmployeeCode" };

  const admin = createAdminClient();
  const password = generatePassword();

  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      employee_code: employeeCode,
      full_name: fullName,
      phone: formOptional(formData, "phone") ?? "",
    },
  });

  if (authError || !created.user) {
    return {
      error: authError?.message.toLowerCase().includes("already registered")
        ? "duplicateEmployeeCode"
        : "generic",
    };
  }

  try {
    const { error: updateError } = await admin
      .from("profiles")
      .update({
        role,
        home_office_id: homeOfficeId,
        department: formOptional(formData, "department"),
        designation: formOptional(formData, "designation"),
        phone: formOptional(formData, "phone"),
        full_name: fullName,
        full_name_bn: formOptional(formData, "full_name_bn"),
        must_change_password: true,
      })
      .eq("id", created.user.id);

    if (updateError) throw new Error(updateError.message);

    if (role === "driver") {
      await admin.from("drivers").insert({ profile_id: created.user.id }).then(() => undefined);
    }
    if (role === "transport_admin" && homeOfficeId) {
      await admin.from("admin_office_scopes").insert({
        profile_id: created.user.id,
        office_id: homeOfficeId,
      }).then(() => undefined);
    }
  } catch {
    await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    return { error: "generic" };
  }

  revalidatePath("/[locale]/admin/employees");
  revalidatePath("/[locale]/admin");
  return {
    ok: true,
    credentials: { employeeCode, fullName, password },
  };
}

export async function updateEmployeeAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const profileId = formString(formData, "profile_id");
  if (!isUuid(profileId)) fail(locale, "/employees", "notFound");

  const { error } = await session.supabase.rpc("admin_update_employee", {
    p_profile_id: profileId,
    p_full_name: formString(formData, "full_name"),
    p_full_name_bn: formOptional(formData, "full_name_bn"),
    p_phone: formOptional(formData, "phone"),
    p_department: formOptional(formData, "department"),
    p_designation: formOptional(formData, "designation"),
    p_home_office_id: formOptional(formData, "home_office_id"),
  });
  if (error) fail(locale, `/employees/${profileId}`, dbErrorKey(error.message));
  revalidatePath("/[locale]/admin/employees");
  saved(locale, `/employees/${profileId}`);
}

export async function setEmployeeRoleAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const profileId = formString(formData, "profile_id");
  const role = formString(formData, "role") as AppRole;
  if (!isUuid(profileId) || !ROLES.includes(role)) fail(locale, "/employees", "invalidInput");

  const { error } = await session.supabase.rpc("admin_set_employee_role", {
    p_profile_id: profileId,
    p_role: role,
  });
  if (error) fail(locale, `/employees/${profileId}`, dbErrorKey(error.message));
  revalidatePath("/[locale]/admin/employees");
  saved(locale, `/employees/${profileId}`);
}

export async function setEmployeeActiveAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const profileId = formString(formData, "profile_id");
  const active = formString(formData, "is_active") === "true";
  if (!isUuid(profileId)) fail(locale, "/employees", "notFound");

  const { error } = await session.supabase.rpc("admin_set_employee_active", {
    p_profile_id: profileId,
    p_active: active,
  });
  if (error) fail(locale, `/employees/${profileId}`, dbErrorKey(error.message));
  revalidatePath("/[locale]/admin/employees");
  saved(locale, `/employees/${profileId}`);
}

export async function resetEmployeePasswordAction(
  profileId: string,
  locale: string,
): Promise<{ password?: string; error?: string }> {
  const session = await requireAdminAction(locale);
  if (!isAdminClientConfigured()) return { error: "noSecretKey" };
  if (!isUuid(profileId)) return { error: "notFound" };

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("id, role, employee_code, full_name")
    .eq("id", profileId)
    .maybeSingle();
  if (!target) return { error: "notFound" };
  if (
    (target.role === "super_admin" || target.role === "transport_admin") &&
    session.profile.role !== "super_admin"
  ) {
    return { error: "unauthorized" };
  }

  const password = generatePassword();
  const { error: authError } = await admin.auth.admin.updateUserById(profileId, { password });
  if (authError) return { error: "generic" };

  const { error: rpcError } = await session.supabase.rpc("admin_require_password_change", {
    p_profile_id: profileId,
  });
  if (rpcError) return { error: dbErrorKey(rpcError.message) };

  revalidatePath("/[locale]/admin/employees");
  return { password };
}

// ── CSV import ───────────────────────────────────────────────────────────────

type CsvRecord = Record<string, string>;

function normaliseRecord(record: CsvRecord): CsvRecord {
  const out: CsvRecord = {};
  for (const [key, value] of Object.entries(record)) {
    out[key.trim().toLowerCase()] = String(value ?? "").trim();
  }
  return out;
}

async function officeMap(session: Awaited<ReturnType<typeof requireAdminAction>>) {
  const { data } = await session.supabase.from("offices").select("id, code");
  return new Map((data ?? []).map((office) => [office.code.toUpperCase(), office.id]));
}

export async function previewEmployeeImport(
  locale: string,
  rawRows: CsvRecord[],
): Promise<ImportResult> {
  const session = await requireAdminAction(locale);
  if (!Array.isArray(rawRows) || rawRows.length === 0) return { error: "importEmpty" };
  if (rawRows.length > 500) return { error: "tooManyRows" };

  const offices = await officeMap(session);
  const admin = createAdminClient();
  const codes = rawRows.map((row) => cleanCode(normaliseRecord(row).employee_code ?? ""));
  const { data: existing } = await admin
    .from("profiles")
    .select("employee_code")
    .in("employee_code", codes.filter(Boolean));
  const existingCodes = new Set((existing ?? []).map((row) => row.employee_code));
  const seen = new Set<string>();

  const rows: ImportRowResult[] = rawRows.map((raw, index) => {
    const row = normaliseRecord(raw);
    const code = cleanCode(row.employee_code ?? "");
    const name = row.full_name ?? "";
    if (!code || !name) {
      return { row: index + 1, employeeCode: code, fullName: name, status: "error", error: "invalidInput" };
    }
    if (seen.has(code)) {
      return { row: index + 1, employeeCode: code, fullName: name, status: "error", error: "duplicateEmployeeCode" };
    }
    seen.add(code);
    if (row.office_code && !offices.has(row.office_code.toUpperCase())) {
      return { row: index + 1, employeeCode: code, fullName: name, status: "error", error: "notFound" };
    }
    if (row.role && !ROLES.includes(row.role as AppRole)) {
      return { row: index + 1, employeeCode: code, fullName: name, status: "error", error: "invalidInput" };
    }
    if (row.role && row.role !== "employee" && session.profile.role !== "super_admin") {
      return { row: index + 1, employeeCode: code, fullName: name, status: "error", error: "unauthorized" };
    }
    return {
      row: index + 1,
      employeeCode: code,
      fullName: name,
      status: "ok",
      action: existingCodes.has(code) ? "update" : "create",
    };
  });

  return {
    ok: true,
    rows,
    canImport: rows.some((row) => row.status === "ok") && isAdminClientConfigured(),
    error: isAdminClientConfigured() ? undefined : "noSecretKey",
  };
}

export async function importEmployeeRows(
  locale: string,
  rawRows: CsvRecord[],
): Promise<ImportResult & { imported?: number; updated?: number; failed?: number; credentials?: CredentialRow[] }> {
  const preview = await previewEmployeeImport(locale, rawRows);
  if (!preview.ok || !preview.rows) return preview;
  if (!isAdminClientConfigured()) return { error: "noSecretKey" };

  const session = await requireAdminAction(locale);
  const offices = await officeMap(session);
  const admin = createAdminClient();
  const credentials: CredentialRow[] = [];
  let imported = 0;
  let updated = 0;
  let failed = 0;
  const finalRows: ImportRowResult[] = [];

  const rawByRow = new Map(rawRows.map((row, index) => [index + 1, normaliseRecord(row)]));

  for (const result of preview.rows) {
    if (result.status === "error") {
      finalRows.push(result);
      failed += 1;
      continue;
    }

    const row = rawByRow.get(result.row);
    if (!row) continue;
    const officeId = row.office_code ? offices.get(row.office_code.toUpperCase()) ?? null : null;
    const role = (row.role || "employee") as AppRole;

    try {
      const existingId = await profileIdForCode(result.employeeCode);
      if (existingId) {
        if (role !== "employee") {
          const { error } = await session.supabase.rpc("admin_set_employee_role", {
            p_profile_id: existingId,
            p_role: role,
          });
          if (error) throw new Error(error.message);
        }
        const { error } = await admin
          .from("profiles")
          .update({
            full_name: result.fullName,
            full_name_bn: row.full_name_bn || null,
            phone: row.phone || null,
            department: row.department || null,
            designation: row.designation || null,
            home_office_id: officeId,
          })
          .eq("id", existingId);
        if (error) throw new Error(error.message);
        updated += 1;
        finalRows.push({ ...result, action: "update" });
        continue;
      }

      let email: string;
      try {
        email = employeeCodeToEmail(result.employeeCode);
      } catch {
        throw new Error("login domain missing");
      }

      const password = generatePassword();
      const { data: created, error: authError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          employee_code: result.employeeCode,
          full_name: result.fullName,
          phone: row.phone ?? "",
        },
      });
      if (authError || !created.user) throw new Error(authError?.message ?? "create failed");

      const { error: updateError } = await admin
        .from("profiles")
        .update({
          role,
          home_office_id: officeId,
          department: row.department || null,
          designation: row.designation || null,
          phone: row.phone || null,
          full_name: result.fullName,
          full_name_bn: row.full_name_bn || null,
          must_change_password: true,
        })
        .eq("id", created.user.id);
      if (updateError) throw new Error(updateError.message);

      if (role === "driver") {
        await admin.from("drivers").insert({ profile_id: created.user.id }).then(() => undefined);
      }
      credentials.push({
        employeeCode: result.employeeCode,
        fullName: result.fullName,
        password,
      });
      imported += 1;
      finalRows.push({ ...result, action: "create" });
    } catch {
      failed += 1;
      finalRows.push({ ...result, status: "error", error: "generic" });
    }
  }

  revalidatePath("/[locale]/admin/employees");
  revalidatePath("/[locale]/admin");
  return {
    ok: true,
    rows: finalRows,
    imported,
    updated,
    failed,
    credentials,
    canImport: false,
  };
}

export async function backToEmployees(locale: string): Promise<never> {
  redirect(`/${locale}/admin/employees`);
}
