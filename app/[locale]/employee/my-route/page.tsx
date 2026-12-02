import { MapPin, Route as RouteIcon, Clock, Armchair, CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireSession } from "@/lib/auth/session";
import { geometryToLngLat } from "@/types/trip";
import { formatClockTime, weekdayLabels } from "@/lib/format";
import { TripMap } from "@/components/map";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function MyRoutePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "employee" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data: assignment } = await session.supabase
    .from("route_assignments")
    .select("*")
    .eq("employee_id", session.userId)
    .eq("status", "active")
    .maybeSingle();

  if (!assignment) {
    return (
      <div className="space-y-4">
        <PageHeader title={t("myRoute")} description={t("noUpcomingHelp")} />
        <EmptyState title={t("noUpcoming")} description={t("noUpcomingHelp")} />
      </div>
    );
  }

  const { data: schedule } = await session.supabase
    .from("route_schedules")
    .select("*")
    .eq("id", assignment.schedule_id)
    .maybeSingle();

  if (!schedule) {
    return <EmptyState title={t("noUpcoming")} description={t("noUpcomingHelp")} />;
  }

  const { data: route } = await session.supabase
    .from("routes")
    .select("*")
    .eq("id", schedule.route_id)
    .maybeSingle();

  const { data: stops } = await session.supabase
    .from("stops")
    .select("*")
    .eq("route_id", schedule.route_id)
    .order("sequence", { ascending: true });

  const { data: vehicle } = schedule.default_vehicle_id
    ? await session.supabase
        .from("vehicles")
        .select("*")
        .eq("id", schedule.default_vehicle_id)
        .maybeSingle()
    : { data: null };

  if (!route || !stops) {
    return <EmptyState title={t("noUpcoming")} description={t("noUpcomingHelp")} />;
  }

  const geometry = geometryToLngLat(route.geometry);
  const myStop = stops.find((stop) => stop.id === assignment.pickup_stop_id);
  const routeName = locale === "bn" && route.name_bn ? route.name_bn : route.name;
  const weekdays = weekdayLabels(locale);
  const dayLabels = schedule.days_of_week
    .slice()
    .sort((a, b) => a - b)
    .map((day) => weekdays.find((item) => item.iso === day)?.label ?? String(day));

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("myRoute")}
        description={routeName}
        action={<Badge variant="success">{tc("active")}</Badge>}
      />

      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="flex items-center gap-1 text-[11px] uppercase text-muted-foreground">
            <Clock className="h-3 w-3" aria-hidden /> {tc("departure")}
          </p>
          <p className="mt-0.5 text-lg font-bold">{formatClockTime(schedule.departure_time, locale)}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="flex items-center gap-1 text-[11px] uppercase text-muted-foreground">
            <Armchair className="h-3 w-3" aria-hidden /> {t("yourSeat")}
          </p>
          <p className="mt-0.5 text-lg font-bold">{assignment.seat_number}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="flex items-center gap-1 text-[11px] uppercase text-muted-foreground">
            <MapPin className="h-3 w-3" aria-hidden /> {t("pickupStop")}
          </p>
          <p className="mt-0.5 truncate text-sm font-bold">
            {myStop ? (locale === "bn" && myStop.name_bn ? myStop.name_bn : myStop.name) : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="flex items-center gap-1 text-[11px] uppercase text-muted-foreground">
            <RouteIcon className="h-3 w-3" aria-hidden /> {tc("bus")}
          </p>
          <p className="mt-0.5 truncate text-sm font-bold">{vehicle?.label ?? "—"}</p>
        </div>
      </div>

      <TripMap
        geometry={geometry}
        stops={stops.map((stop) => ({
          id: stop.id,
          name: locale === "bn" && stop.name_bn ? stop.name_bn : stop.name,
          latitude: stop.latitude,
          longitude: stop.longitude,
          sequence: stop.sequence,
          isMine: stop.id === assignment.pickup_stop_id,
        }))}
        color={route.color}
        height={320}
        ariaLabel={t("mapAria")}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4" aria-hidden />
            {t("routeStops")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1">
            {dayLabels.map((label) => (
              <Badge key={label} variant="muted">
                {label}
              </Badge>
            ))}
          </div>
          <ol className="space-y-0">
            {stops.map((stop) => {
              const mine = stop.id === assignment.pickup_stop_id;
              return (
                <li key={stop.id} className="flex gap-3 py-1.5">
                  <span
                    className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-bold ${
                      mine
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-primary/30 bg-primary/5 text-primary"
                    }`}
                    aria-hidden
                  >
                    {stop.sequence}
                  </span>
                  <div className="min-w-0 flex-1 border-b border-border pb-2">
                    <p className="truncate text-sm font-medium">
                      {locale === "bn" && stop.name_bn ? stop.name_bn : stop.name}
                      {mine ? (
                        <span className="ms-2 text-[10px] font-bold uppercase text-warning">
                          {t("yourStop")}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      +{stop.offset_min} {tc("min")}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
