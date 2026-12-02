"use client";

import { Wifi, WifiOff, Loader2, BatteryCharging } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatLastSeen } from "@/lib/format";
import type { VehicleSharingState } from "@/lib/tracking/use-vehicle-sharing";

export function SharingIndicator({ state }: { state: VehicleSharingState }) {
  const t = useTranslations("driver");
  const error =
    state.error === "gpsDenied"
      ? t("gpsDenied")
      : state.error === "gpsUnavailable"
        ? t("gpsUnavailable")
        : state.error === "insecureContext"
          ? t("insecureContext")
          : state.error === "tripNotActive"
            ? t("tripCancelledByAdmin")
            : state.error === "network"
              ? t("offlineQueuedHint")
              : null;

  return (
    <div
      className={`rounded-xl border p-3 text-sm ${
        state.sharing && !error
          ? "border-success/30 bg-success/10"
          : "border-warning/30 bg-warning/10"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 font-semibold">
        {state.sharing && !error ? (
          <Wifi className="h-4 w-4 text-success" aria-hidden />
        ) : (
          <WifiOff className="h-4 w-4 text-warning" aria-hidden />
        )}
        {state.sharing && !error ? t("sharingLocation") : t("notSharing")}
      </div>

      {error ? <p className="mt-1 text-xs text-foreground/80">{error}</p> : null}

      <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-muted-foreground">
        <div>
          <dt className="inline">{t("connectivityOnline")}: </dt>
          <dd className="inline">
            {state.online ? t("connectivityOnline") : t("connectivityOffline")}
          </dd>
        </div>
        <div>
          <dt className="inline">{t("gpsAccuracy", { meters: state.lastFix?.accuracy ? Math.round(state.lastFix.accuracy) : "—" })}</dt>
        </div>
        <div>
          <dt className="inline">
            {t("lastSent", { time: state.lastSentAt ? formatLastSeen(state.lastSentAt) : "—" })}
          </dt>
        </div>
        {state.queued > 0 ? (
          <div className="font-semibold text-warning">
            {t("queuedPoints", { count: state.queued })}
          </div>
        ) : null}
      </dl>

      {state.wakeLockActive ? (
        <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
          <BatteryCharging className="h-3.5 w-3.5" aria-hidden />
          {t("keepScreenOn")}
        </p>
      ) : null}

      {!state.sharing && state.permission === "unknown" ? (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          {t("waitingForLocation")}
        </p>
      ) : null}
    </div>
  );
}
