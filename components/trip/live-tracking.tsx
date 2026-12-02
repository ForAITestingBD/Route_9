"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  Check,
  Circle,
  Clock,
  Gauge,
  Loader2,
  MapPin,
  Navigation,
  Radio,
  SkipForward,
  WifiOff,
} from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { appConfig } from "@/lib/config";
import { estimateEta, formatDuration, isDelayed } from "@/lib/eta";
import { formatLastSeen, formatTime } from "@/lib/format";
import { geometryToLngLat, type TripCard, type TripLive } from "@/types/trip";
import { TripMap } from "@/components/map";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { TrackerShare } from "@/components/trip/tracker-share";
import { TripStatusBadge } from "@/components/trip/status-badge";
import type { TripStatus } from "@/types/database";

type TransportState = "connecting" | "realtime" | "polling";

export function LiveTracking({
  initialTrip,
  locale,
  targetStopId,
  consentGiven = false,
}: {
  initialTrip: TripCard;
  locale: string;
  targetStopId?: string | null;
  consentGiven?: boolean;
}) {
  const t = useTranslations("employee");
  const td = useTranslations("driver");
  const ts = useTranslations("status");
  const tCommon = useTranslations("common");

  const [trip, setTrip] = useState<TripCard>(initialTrip);
  const [transport, setTransport] = useState<TransportState>(
    appConfig.trackingTransport === "realtime" ? "connecting" : "polling",
  );
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const ratioRef = useRef<number | null>(null);
  const tripId = trip.id;

  const refresh = useCallback(async () => {
    try {
      const supabase = getBrowserSupabase();
      const { data, error: rpcError } = await supabase.rpc("get_my_trip", { p_trip_id: tripId });
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      if (data) setTrip(data as unknown as TripCard);
    } catch {
      setError("network");
    }
  }, [tripId]);

  useEffect(() => {
    const ticker = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (appConfig.trackingTransport !== "realtime") return;

    const supabase = getBrowserSupabase();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          await supabase.realtime.setAuth(data.session.access_token);
        }
      } catch {
        // The channel join below will fall back to polling on failure.
      }
      if (cancelled) return;

      channel = supabase
        .channel(`trip:${tripId}`, { config: { private: true } })
        .on("broadcast", { event: "location" }, (message) => {
          const live = message.payload as TripLive;
          setTrip((prev) => (prev ? { ...prev, live } : prev));
          setNow(Date.now());
        })
        .on("broadcast", { event: "status" }, (message) => {
          const payload = message.payload as { status?: TripStatus };
          if (payload.status) {
            setTrip((prev) => (prev ? { ...prev, status: payload.status as TripStatus } : prev));
          }
          void refresh();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") setTransport("realtime");
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setTransport("polling");
          }
        });
    })();

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [tripId, refresh]);

  useEffect(() => {
    const delay = transport === "realtime" ? 60_000 : 15_000;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, delay);
    return () => window.clearInterval(interval);
  }, [transport, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const geometry = useMemo(() => geometryToLngLat(trip.route.geometry), [trip.route.geometry]);
  const myStop = targetStopId ? trip.stops.find((stop) => stop.id === targetStopId) : null;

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
        targetStopId: myStop?.id ?? null,
        delayThresholdMin: appConfig.eta.delayThresholdMin,
        gpsStaleSeconds: appConfig.eta.gpsStaleSeconds,
        // Intentional: smoothing state must not trigger a re-render of its own.
        // eslint-disable-next-line react-hooks/refs
        observedRatio: ratioRef.current,
      }),
    [trip.stops, trip.live, geometry, now, myStop?.id],
  );

  useEffect(() => {
    ratioRef.current = eta.speedRatio;
  }, [eta.speedRatio]);

  const gpsAgeSeconds = trip.live
    ? Math.max(0, (now - new Date(trip.live.recorded_at).getTime()) / 1000)
    : null;
  const signalLost = gpsAgeSeconds !== null && gpsAgeSeconds > appConfig.eta.gpsStaleSeconds;
  const delayed = isDelayed(eta.delayMinutes, appConfig.eta.delayThresholdMin);
  const isLive = trip.status === "in_progress";
  const routeName = locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name;

  const confidenceLabel =
    eta.confidence === "high"
      ? t("confidenceHigh")
      : eta.confidence === "medium"
        ? t("confidenceMedium")
        : t("confidenceLow");
  const confidenceVariant =
    eta.confidence === "high" ? "success" : eta.confidence === "medium" ? "warning" : "outline";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight">{routeName}</h1>
          <p className="text-sm text-muted-foreground">
            {trip.route.code} · {tCommon("trip")} {formatTime(trip.planned_start, locale)}
          </p>
        </div>
        <TripStatusBadge status={trip.status} />
      </div>

      {trip.status === "cancelled" ? (
        <Alert variant="danger" title={t("tripCancelled")}>
          {trip.cancel_reason}
        </Alert>
      ) : null}
      {trip.status === "completed" ? (
        <Alert variant="info" title={t("tripCompleted")}>
          {formatTime(trip.ended_at, locale)}
        </Alert>
      ) : null}
      {trip.status === "scheduled" ? (
        <Alert variant="info" title={t("tripNotStarted")}>
          {t("plannedTime")}: {formatTime(trip.planned_start, locale)}
        </Alert>
      ) : null}
      {trip.status === "paused" ? (
        <Alert variant="warning" title={t("tripPaused")} />
      ) : null}
      {error ? <Alert variant="danger" title={tCommon("error")} /> : null}

      {!myStop && targetStopId ? (
        <Alert variant="warning" title={t("noUpcoming")} />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            {myStop ? t("etaToStop") : t("nextStop")}
          </p>
          <p className="mt-1 text-3xl font-bold tabular-nums">
            {isLive || trip.status === "scheduled" ? formatDuration(eta.etaSeconds, locale) : "—"}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <Badge variant={confidenceVariant}>
              {t("etaConfidence")}: {confidenceLabel}
            </Badge>
            {delayed ? <Badge variant="warning">{ts("delayed")}</Badge> : null}
            {eta.offRouteM !== null && eta.offRouteM > appConfig.eta.offRouteMeters ? (
              <Badge variant="warning">{t("etaBasisWeak")}</Badge>
            ) : null}
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">{t("remainingDistance")}</dt>
              <dd className="font-semibold">
                {eta.remainingMeters < 1000
                  ? `${Math.round(eta.remainingMeters)} m`
                  : `${(eta.remainingMeters / 1000).toFixed(1)} km`}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("plannedTime")}</dt>
              <dd className="font-semibold">{formatTime(eta.plannedArrival, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("liveTime")}</dt>
              <dd className="font-semibold">
                {eta.basis === "live" ? formatTime(eta.estimatedArrival, locale) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("lastUpdated")}</dt>
              <dd className="font-semibold">
                {trip.live ? formatLastSeen(trip.live.recorded_at, now) : t("noSignal")}
              </dd>
            </div>
          </dl>
          <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
            <Gauge className="h-3 w-3" aria-hidden />
            {eta.basis === "live" ? t("etaBasisLive") : t("etaBasisWeak")}
          </p>
        </div>

        <div className="space-y-3">
          {signalLost ? (
            <Alert variant="warning" title={t("signalLostSince", { time: formatLastSeen(trip.live?.recorded_at ?? null, now) })} />
          ) : null}
          {isLive && !trip.live ? (
            <Alert variant="warning" title={t("noSignal")} />
          ) : null}
          {transport === "polling" && isLive ? (
            <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Radio className="h-3.5 w-3.5" aria-hidden />
              Polling
            </p>
          ) : null}
          {trip.live ? (
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg bg-muted/60 p-2.5">
                <p className="text-[11px] uppercase text-muted-foreground">{t("busLabel")}</p>
                <p className="font-semibold">{trip.vehicle.label}</p>
                <p className="text-xs text-muted-foreground">{trip.vehicle.registration_number}</p>
              </div>
              <div className="rounded-lg bg-muted/60 p-2.5">
                <p className="text-[11px] uppercase text-muted-foreground">{t("yourSeat")}</p>
                <p className="font-semibold">{trip.seat_number ?? "—"}</p>
                <p className="text-xs text-muted-foreground">{myStop?.name ?? "—"}</p>
              </div>
            </div>
          ) : null}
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
          isMine: stop.id === myStop?.id,
        }))}
        vehicle={
          trip.live
            ? {
                latitude: trip.live.latitude,
                longitude: trip.live.longitude,
                heading_deg: trip.live.heading_deg,
              }
            : null
        }
        color={trip.route.color}
        height={340}
        ariaLabel={t("mapAria")}
        recenterLabel={t("centerOnBus")}
      />

      {trip.role === "tracker" && trip.can_share ? (
        <TrackerShare tripId={trip.id} active={isLive} initialConsent={consentGiven} />
      ) : null}

      <section aria-labelledby="stops-heading" className="rounded-xl border border-border bg-card">
        <h2 id="stops-heading" className="border-b border-border px-4 py-3 text-sm font-semibold">
          {t("routeStops")}
        </h2>
        <ol className="divide-y divide-border">
          {trip.stops.map((stop) => {
            const mine = stop.id === myStop?.id;
            const done = stop.status === "departed" || stop.status === "arrived";
            const skipped = stop.status === "skipped";
            return (
              <li
                key={stop.id}
                className={`flex items-center gap-3 px-4 py-2.5 text-sm ${mine ? "bg-accent/10" : ""}`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${
                    mine
                      ? "border-accent bg-accent text-accent-foreground"
                      : done
                        ? "border-success/40 bg-success/10 text-success"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                  aria-hidden
                >
                  {skipped ? (
                    <SkipForward className="h-3.5 w-3.5" />
                  ) : done ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-2.5 w-2.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {locale === "bn" && stop.name_bn ? stop.name_bn : stop.name}
                    {mine ? (
                      <span className="ms-2 inline-flex items-center gap-0.5 rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-bold uppercase text-warning">
                        <MapPin className="h-2.5 w-2.5" aria-hidden />
                        {t("yourStop")}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("plannedTime")}: {formatTime(stop.planned_arrival, locale)}
                    {stop.actual_arrival ? ` · ${formatTime(stop.actual_arrival, locale)}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{ts(stop.status)}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <p className="flex items-center gap-1 text-center text-[11px] text-muted-foreground">
        {transport === "realtime" ? (
          <Navigation className="h-3 w-3" aria-hidden />
        ) : (
          <WifiOff className="h-3 w-3" aria-hidden />
        )}
        {t("privacyFoot")}
      </p>

      {error ? (
        <p className="flex items-center gap-1 text-xs text-danger">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          {error === "network" ? td("connectivityOffline") : error}
        </p>
      ) : null}
      {transport === "connecting" ? (
        <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
          {tCommon("loading")}
        </p>
      ) : null}
    </div>
  );
}
