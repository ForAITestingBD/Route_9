export const privacy = {
  short:
    "Only the vehicle location is shared, only during an active trip. Passenger locations are never collected.",
  retentionNote:
    "Live location is deleted when the trip ends. Breadcrumb history is kept for the configured retention period (default 30 days) and is visible only to transport admins.",
  consentVersion: "pilot-1",
} as const;
