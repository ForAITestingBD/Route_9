"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { tripStatusVariant } from "@/lib/status";
import type { TripStatus } from "@/types/database";

export function TripStatusBadge({ status }: { status: TripStatus }) {
  const t = useTranslations("status");
  return <Badge variant={tripStatusVariant(status)}>{t(status)}</Badge>;
}

export function PassengerStatusBadge({ status }: { status: string }) {
  const t = useTranslations("status");
  const variant =
    status === "boarded" ? "success" : status === "no_show" ? "danger" : status === "cancelled" ? "muted" : "outline";
  return <Badge variant={variant}>{t(status)}</Badge>;
}
