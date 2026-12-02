import type { AppRole } from "@/types/database";

export const ADMIN_ROLES: AppRole[] = ["super_admin", "transport_admin"];

export function isAdminRole(role: AppRole): boolean {
  return role === "super_admin" || role === "transport_admin";
}

export function homePathForRole(role: AppRole | null | undefined): string {
  switch (role) {
    case "super_admin":
    case "transport_admin":
      return "/admin";
    case "driver":
      return "/driver";
    case "employee":
    default:
      return "/employee";
  }
}

export function roleLabelKey(role: AppRole): string {
  return `roles.${role}`;
}
