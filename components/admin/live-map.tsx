"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Signal, SignalZero } from "lucide-react";
import { useTranslations } from "next-intl";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { appConfig } from "@/lib/config";
import { formatLastSeen } from "@/lib/format";
import { geometryToLngLat, type LiveAdminTrip } from "@/types/trip";
import { TripMap } from "@/components/map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/table";

export function AdminLiveMap({ locale, initialTrips }: { locale: string; initialTrips: LiveAdminTrip[] }) {
  const t = useTranslations("admin");
  const td = useTranslations("driver");
  const ts = useTranslations("status");
  const [trips, setTrips] = useState(initialTrips);
  const [selected, setSelected] = useState<string | null>(initialTrips[0]?.id ?? null);
  const [lastRefresh, setLastRefresh] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const { data, error: rpcError } = await getBrowserSupabase().rpc("get_admin_live_trips");
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      setTrips((data ?? []) as unknown as LiveAdminTrip[]);
      setLastRefresh(Date.now());
      setError(null);
    } catch {
      setError("network");
    } finally {
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 10_000);
    const tick = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [refresh]);

  const active = useMemo(() => trips.find((trip) => trip.id === selected) ?? trips[0] ?? null, [trips, selected]);
  const staleSeconds = appConfig.eta.gpsStaleSeconds * 5;
  const stale = (trip: LiveAdminTrip) =>
    !trip.live || (now - new Date(trip.live.recorded_at).getTime()) / 1000 > staleSeconds;

  if (trips.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState title={t("noActiveTrips")} description={t("trackingSubtitle")} />
        <Button variant="outline" onClick={() => void refresh(true)} disabled={refreshing}>
          <RefreshCw className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden />
          {t("lastRefresh", { time: formatLastSeen(new Date(lastRefresh).toISOString(), now) })}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {t("lastRefresh", { time: new Date(lastRefresh).toLocaleTimeString(locale) })}
        </p>
        <Button size="sm" variant="outline" onClick={() => void refresh(true)} disabled={refreshing}>
          {refreshing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden />
          )}
          {t("lastUpdate")}
        </Button>
      </div>

      {error ? <Alert variant="warning" title={t("actionFailed")}>{error}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          {active ? (
            <>
              <TripMap
                geometry={geometryToLngLat(active.route.geometry)}
                stops={active.stops.map((stop) => ({
                  id: stop.id,
                  name: locale === "bn" && stop.name_bn ? stop.name_bn : stop.name,
                  latitude: stop.latitude,
                  longitude: stop.longitude,
                  sequence: stop.sequence,
                }))}
                vehicle={
                  active.live
                    ? {
                        latitude: active.live.latitude,
                        longitude: active.live.longitude,
                        heading_deg: active.live.heading_deg,
                      }
                    : null
                }
                color={active.route.color}
                height={380}
                ariaLabel={t("tracking")}
              />
              <div className="rounded-xl border border-border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">
                    {locale === "bn" && active.route.name_bn ? active.route.name_bn : active.route.name}
                  </p>
                  <Badge variant={stale(active) ? "warning" : "success"}>
                    {stale(active) ? ts("signal_lost") : ts("sharing")}
                  </Badge>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-muted-foreground">{t("speed")}</dt>
                    <dd className="font-semibold">
                      {active.live?.speed_mps !== null && active.live?.speed_mps !== undefined
                        ? `${Math.round(active.live.speed_mps * 3.6)} km/h`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("heading")}</dt>
                    <dd className="font-semibold">
                      {active.live?.heading_deg !== null && active.live?.heading_deg !== undefined
                        ? `${Math.round(active.live.heading_deg)}°`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("passengersCount", { count: active.passenger_count })}</dt>
                    <dd className="font-semibold">{active.vehicle.label}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t("lastUpdate")}</dt>
                    <dd className="font-semibold">
                      {active.live ? formatLastSeen(active.live.recorded_at, now) : td("waitingForLocation")}
                    </dd>
                  </div>
                </dl>
              </div>
            </>
          ) : null}
        </div>

        <ul className="space-y-2">
          {trips.map((trip) => {
            const isSelected = trip.id === active?.id;
            const lost = stale(trip);
            return (
              <li key={trip.id}>
                <button
                  type="button"
                  onClick={() => setSelected(trip.id)}
                  aria-pressed={isSelected}
                  className={`w-full rounded-xl border p-3 text-left text-sm transition-colors ${
                    isSelected ? "border-primary/40 bg-primary/5" : "border-border bg-card hover:bg-muted/50"
                  }`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {trip.vehicle.label} · {t("passengersCount", { count: trip.passenger_count })}
                      </span>
                    </span>
                    {lost ? (
                      <SignalZero className="h-4 w-4 shrink-0 text-warning" aria-label={ts("signal_lost")} />
                    ) : (
                      <Signal className="h-4 w-4 shrink-0 text-success" aria-label={ts("sharing")} />
                    )}
                  </span>
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    {trip.live ? formatLastSeen(trip.live.recorded_at, now) : td("waitingForLocation")}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
