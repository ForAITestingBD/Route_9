import "server-only";

import { normaliseEmployeeCodeForEmail } from "@/lib/utils";

/**
 * Employee ID → internal auth email. No email is ever sent; the domain only needs to be
 * stable and unique per Supabase project. Changing it after accounts exist breaks login.
 */
export function employeeEmailDomain(): string {
  const domain = process.env.EMPLOYEE_LOGIN_EMAIL_DOMAIN?.trim().toLowerCase();
  if (!domain) {
    throw new Error(
      "EMPLOYEE_LOGIN_EMAIL_DOMAIN is not set. It is required for Employee ID login and account creation.",
    );
  }
  return domain;
}

export function employeeCodeToEmail(employeeCode: string): string {
  const local = normaliseEmployeeCodeForEmail(employeeCode);
  if (!local) throw new Error("Invalid employee code.");
  return `${local}@${employeeEmailDomain()}`;
}
