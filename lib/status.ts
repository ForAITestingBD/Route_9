import type { TripStatus } from "@/types/database";

export type StatusVariant = "default" | "muted" | "success" | "warning" | "danger" | "outline";

export function tripStatusVariant(status: TripStatus): StatusVariant {
  switch (status) {
    case "in_progress":
      return "success";
    case "paused":
      return "warning";
    case "cancelled":
      return "danger";
    case "completed":
      return "muted";
    case "scheduled":
    default:
      return "default";
  }
}

export function tripStatusKey(status: TripStatus): string {
  return `status.${status}`;
}
