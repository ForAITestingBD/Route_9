"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  Bus,
  Check,
  Circle,
  Clock,
  Loader2,
  MapPin,
  Pause,
  Phone,
  Play,
  SkipForward,
  Square,
  UserCheck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { appConfig } from "@/lib/config";
import { estimateEta, formatDuration } from "@/lib/eta";
import { formatLastSeen, formatTime } from "@/lib/format";
import { geometryToLngLat, type ManifestRow, type TripCard } from "@/types/trip";
import { useVehicleSharing } from "@/lib/tracking/use-vehicle-sharing";
import { TripMap } from "@/components/map";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SharingIndicator } from "@/components/trip/sharing-indicator";
import { TripStatusBadge } from "@/components/trip/status-badge";
import { PassengerStatusBadge } from "@/components/trip/status-badge";
import { TrackerShare } from "@/components/trip/tracker-share";
import type { TripStopStatus } from "@/types/database";

const TRACKING_FILTER = {
  minAccuracyM: appConfig.tracking.accuracyThresholdM,
  movingSpeedMps: 1.5,
  minDistanceM: appConfig.tracking.minDistanceM,
  movingIntervalMs: appConfig.tracking.movingIntervalMs,
  stationaryIntervalMs: appConfig.tracking.stationaryIntervalMs,
} as const;

export function DriverTrip({
  initialTrip,
  manifest,
  consentGiven: initialConsent,
  locale,
}: {
  initialTrip: TripCard;
  manifest: ManifestRow[];
  consentGiven: boolean;
  locale: string;
}) {
  const t = useTranslations("driver");
  const te = useTranslations("employee");
  const ts = useTranslations("status");
  const tc = useTranslations("common");
  const router = useRouter();

  const [trip, setTrip] = useState(initialTrip);
  const [rows, setRows] = useState(manifest);
  const [consentGiven, setConsentGiven] = useState(initialConsent);
  const [accepted, setAccepted] = useState(false);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());

  const isDriver = trip.role === "driver";
  const isActive = trip.status === "in_progress";
  const sharing = useVehicleSharing({
    tripId: trip.id,
    active: isActive,
    enabled: isDriver && (consentGiven || accepted),
    intervals: TRACKING_FILTER,
  });

  const geometry = useMemo(() => geometryToLngLat(trip.route.geometry), [trip.route.geometry]);
  const nextStop =
    trip.stops.find((stop) => stop.status === "pending") ?? trip.stops[trip.stops.length - 1];
  const eta = useMemo(
    () =>
      estimateEta({
        stops: trip.stops,
        geometry,
        fix: trip.live
          ? {
              latitude: trip.live.latitude,
              longitude: trip.live.longitude,
              speedMps: trip.live.speed_mps,
              accuracyM: trip.live.accuracy_m,
              recordedAt: trip.live.recorded_at,
            }
          : null,
        now: new Date(now),
        targetStopId: nextStop?.id ?? null,
      }),
    [trip.stops, trip.live, geometry, now, nextStop?.id],
  );

  const routeName = locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name;
  const boarded = rows.filter((row) => row.status === "boarded").length;

  const call = (fn: () => PromiseLike<{ error: { message: string } | null }>, success: string) => {
    startTransition(async () => {
      const { error } = await fn();
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(success);
      router.refresh();
    });
  };

  const startTrip = () => {
    if (!consentGiven && !accepted) {
      toast.error(t("consentRequired"));
      return;
    }
    startTransition(async () => {
      const supabase = getBrowserSupabase();
      if (!consentGiven) {
        const consent = await supabase.rpc("give_consent");
        if (consent.error) {
          toast.error(consent.error.message);
          return;
        }
        setConsentGiven(true);
      }
      const { error } = await supabase.rpc("start_trip", { p_trip_id: trip.id });
      if (error) {
        toast.error(error.message);
        return;
      }
      setTrip((prev) => ({ ...prev, status: "in_progress", started_at: new Date().toISOString() }));
      setNow(Date.now());
      toast.success(t("tripStarted"));
      router.refresh();
    });
  };

  const pauseTrip = () => {
    startTransition(async () => {
      const { error } = await getBrowserSupabase().rpc("pause_trip", { p_trip_id: trip.id });
      if (error) {
        toast.error(error.message);
        return;
      }
      setTrip((prev) => ({ ...prev, status: "paused", live: null }));
      toast.success(t("tripPaused"));
      router.refresh();
    });
  };

  const resumeTrip = () => {
    startTransition(async () => {
      const { error } = await getBrowserSupabase().rpc("resume_trip", { p_trip_id: trip.id });
      if (error) {
        toast.error(error.message);
        return;
      }
      setTrip((prev) => ({ ...prev, status: "in_progress" }));
      toast.success(t("tripResumed"));
      router.refresh();
    });
  };

  const endTrip = () => {
    if (!window.confirm(t("endConfirm"))) return;
    startTransition(async () => {
      const { error } = await getBrowserSupabase().rpc("end_trip", { p_trip_id: trip.id });
      if (error) {
        toast.error(error.message);
        return;
      }
      setTrip((prev) => ({ ...prev, status: "completed", live: null }));
      toast.success(t("tripEnded"));
      router.refresh();
    });
  };

  const setStopStatus = (stopId: string, status: TripStopStatus) => {
    const labels: Record<string, string> = {
      arrived: t("arrived"),
      departed: t("departed"),
      skipped: t("skip"),
    };
    startTransition(async () => {
      const { error } = await getBrowserSupabase().rpc("set_trip_stop_status", {
        p_trip_id: trip.id,
        p_stop_id: stopId,
        p_status: status,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      setTrip((prev) => ({
        ...prev,
        stops: prev.stops.map((stop) =>
          stop.id === stopId
            ? {
                ...stop,
                status,
                actual_arrival:
                  status === "arrived" || status === "departed"
                    ? (stop.actual_arrival ?? new Date().toISOString())
                    : stop.actual_arrival,
                actual_departure:
                  status === "departed" ? new Date().toISOString() : stop.actual_departure,
              }
            : stop,
        ),
      }));
      toast.success(labels[status] ?? ts(status));
      router.refresh();
    });
  };

  const setPassengerStatus = (employeeId: string, status: "boarded" | "no_show" | "expected") => {
    startTransition(async () => {
      const { error } = await getBrowserSupabase().rpc("set_trip_passenger_status", {
        p_trip_id: trip.id,
        p_employee_id: employeeId,
        p_status: status,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      setRows((prev) =>
        prev.map((row) =>
          row.employee_id === employeeId
            ? {
                ...row,
                status,
                boarded_at: status === "boarded" ? new Date().toISOString() : null,
              }
            : row,
        ),
      );
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            href="/driver"
            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            {t("backToDashboard")}
          </Link>
          <h1 className="text-xl font-bold leading-tight">{routeName}</h1>
          <p className="text-sm text-muted-foreground">
            {trip.vehicle.label} · {trip.vehicle.registration_number}
          </p>
        </div>
        <TripStatusBadge status={trip.status} />
      </div>

      {trip.status === "cancelled" ? (
        <Alert variant="danger" title={t("tripCancelledByAdmin")}>
          {trip.cancel_reason}
        </Alert>
      ) : null}

      {!isDriver ? (
        <TrackerShare tripId={trip.id} active={isActive} initialConsent={consentGiven} />
      ) : null}

      {isDriver && !consentGiven && !accepted ? (
        <section className="rounded-xl border border-primary/30 bg-primary/5 p-4">
          <h2 className="font-semibold">{t("consentTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("consentBody1")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("consentBody2")}</p>
          <label className="mt-3 flex items-start gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            {t("consentAccept")}
          </label>
          <p className="mt-2 text-xs text-muted-foreground">{t("locationOnlyVehicle")}</p>
        </section>
      ) : null}

      {isDriver ? (
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap gap-2">
            {trip.status === "scheduled" ? (
              <Button onClick={startTrip} disabled={pending} className="flex-1 sm:flex-none">
                {pending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Play className="h-4 w-4" aria-hidden />
                )}
                {pending ? t("starting") : t("startTrip")}
              </Button>
            ) : null}
            {trip.status === "in_progress" ? (
              <Button onClick={pauseTrip} disabled={pending} variant="outline">
                <Pause className="h-4 w-4" aria-hidden />
                {t("pause")}
              </Button>
            ) : null}
            {trip.status === "paused" ? (
              <Button onClick={resumeTrip} disabled={pending}>
                <Play className="h-4 w-4" aria-hidden />
                {t("resume")}
              </Button>
            ) : null}
            {trip.status === "in_progress" || trip.status === "paused" ? (
              <Button onClick={endTrip} disabled={pending} variant="danger">
                {pending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Square className="h-4 w-4" aria-hidden />
                )}
                {pending ? t("ending") : t("end")}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {trip.status === "scheduled"
              ? t("startHint")
              : trip.status === "in_progress"
                ? t("pauseHint")
                : trip.status === "paused"
                  ? t("resume")
                  : t("endHint")}
          </p>
          {isDriver && (consentGiven || accepted) ? <SharingIndicator state={sharing} /> : null}
          <p className="text-xs text-muted-foreground">{t("batteryHint")}</p>
        </section>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("nextStop")}
          </p>
          <p className="mt-1 text-lg font-bold">
            {nextStop
              ? locale === "bn" && nextStop.name_bn
                ? nextStop.name_bn
                : nextStop.name
              : "—"}
          </p>
          <p className="text-sm text-muted-foreground">
            <Clock className="me-1 inline h-3.5 w-3.5" aria-hidden />
            {t("stopProgress")}: {formatTime(nextStop?.planned_arrival, locale)}
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {formatDuration(eta.etaSeconds, locale)}
          </p>
          <p className="text-xs text-muted-foreground">
            {trip.live
              ? t("lastSent", { time: formatLastSeen(trip.live.recorded_at, now) })
              : t("waitingForLocation")}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("manifest")}
          </p>
          <p className="mt-1 text-2xl font-bold">
            {boarded}/{rows.length}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("passengerCount", { count: rows.length })}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <Badge variant="success">
              {ts("boarded")}: {boarded}
            </Badge>
            <Badge variant="outline">
              {ts("expected")}: {rows.length - boarded}
            </Badge>
          </div>
        </div>
      </div>

      <TripMap
        geometry={geometry}
        stops={trip.stops.map((stop) => ({
          id: stop.id,
          name: locale === "bn" && stop.name_bn ? stop.name_bn : stop.name,
          latitude: stop.latitude,
          longitude: stop.longitude,
          sequence: stop.sequence,
        }))}
        vehicle={
          trip.live
            ? {
                latitude: trip.live.latitude,
                longitude: trip.live.longitude,
                heading_deg: trip.live.heading_deg,
              }
            : sharing.lastFix
              ? {
                  latitude: sharing.lastFix.latitude,
                  longitude: sharing.lastFix.longitude,
                  heading_deg: sharing.lastFix.heading,
                }
              : null
        }
        color={trip.route.color}
        height={300}
        ariaLabel={te("mapAria")}
        recenterLabel={te("centerOnBus")}
      />

      <section
        aria-labelledby="progress-heading"
        className="rounded-xl border border-border bg-card"
      >
        <h2
          id="progress-heading"
          className="border-b border-border px-4 py-3 text-sm font-semibold"
        >
          {t("stopProgress")}
        </h2>
        <ol className="divide-y divide-border">
          {trip.stops.map((stop) => (
            <li key={stop.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border bg-card text-xs font-bold text-muted-foreground"
                aria-hidden
              >
                {stop.sequence}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {locale === "bn" && stop.name_bn ? stop.name_bn : stop.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatTime(stop.planned_arrival, locale)}
                  {stop.actual_arrival ? ` → ${formatTime(stop.actual_arrival, locale)}` : ""}
                </p>
              </div>
              <Badge
                variant={
                  stop.status === "departed"
                    ? "success"
                    : stop.status === "skipped"
                      ? "muted"
                      : stop.status === "arrived"
                        ? "warning"
                        : "outline"
                }
              >
                {ts(stop.status)}
              </Badge>
              {isDriver && isActive && stop.status !== "departed" && stop.status !== "skipped" ? (
                <div className="flex gap-1">
                  {stop.status === "pending" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => setStopStatus(stop.id, "arrived")}
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden />
                      {t("markArrived")}
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    onClick={() => setStopStatus(stop.id, "departed")}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    {t("markDeparted")}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="manifest-heading"
        className="rounded-xl border border-border bg-card"
      >
        <h2
          id="manifest-heading"
          className="border-b border-border px-4 py-3 text-sm font-semibold"
        >
          {t("manifest")}
        </h2>
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t("noPassengers")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {row.full_name}
                    <span className="ms-1 text-xs font-normal text-muted-foreground">
                      {row.employee_code}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tc("seat")} {row.seat_number} · {row.stop_name}
                  </p>
                </div>
                <PassengerStatusBadge status={row.status} />
                {isDriver && (trip.status === "in_progress" || trip.status === "paused") ? (
                  <div className="flex gap-1">
                    {row.status !== "boarded" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => setPassengerStatus(row.employee_id, "boarded")}
                        aria-label={ts("boarded")}
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    ) : null}
                    {row.status !== "no_show" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => setPassengerStatus(row.employee_id, "no_show")}
                        aria-label={ts("no_show")}
                      >
                        <UserX className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {row.phone ? (
                  <a
                    href={`tel:${row.phone}`}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-card px-2 text-xs font-semibold text-primary"
                    aria-label={`${t("callPassenger")} ${row.full_name}`}
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden />
                    {t("callPassenger")}
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
        <Bus className="h-3 w-3" aria-hidden />
        {t("locationOnlyVehicle")}
      </p>
      {pending ? (
        <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
          {tc("saving")}
        </p>
      ) : null}
    </div>
  );
}
