import { BarChart3, Download } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { addDays, dhakaDateString, formatDate, formatTime } from "@/lib/format";
import { TripStatusBadge } from "@/components/trip/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; to?: string; route?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const ts = await getTranslations({ locale, namespace: "status" });

  const today = dhakaDateString();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(query.from ?? "") ? query.from! : addDays(today, -7);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(query.to ?? "") ? query.to! : today;

  let tripsQuery = session.supabase
    .from("trips")
    .select("*")
    .gte("trip_date", from)
    .lte("trip_date", to)
    .order("trip_date", { ascending: false })
    .order("planned_start", { ascending: false })
    .limit(500);
  if (query.route) tripsQuery = tripsQuery.eq("route_id", query.route);

  const [tripResult, routeResult, stopResult] = await Promise.all([
    tripsQuery,
    session.supabase.from("routes").select("id, code, name, name_bn").order("name"),
    session.supabase.from("trip_stops").select("trip_id, planned_arrival, actual_arrival, sequence").limit(5000),
  ]);

  const trips = tripResult.data ?? [];
  const routes = routeResult.data ?? [];
  const routeMap = new Map(routes.map((route) => [route.id, route]));
  const tripIds = new Set(trips.map((trip) => trip.id));
  const relevantStops = (stopResult.data ?? []).filter((stop) => tripIds.has(stop.trip_id));
  const stopMap = new Map<string, typeof relevantStops>();
  for (const stop of relevantStops) {
    const list = stopMap.get(stop.trip_id) ?? [];
    list.push(stop);
    stopMap.set(stop.trip_id, list);
  }

  const { data: passengerRows } = tripIds.size
    ? await session.supabase
        .from("trip_passengers")
        .select("trip_id, status")
        .in("trip_id", [...tripIds])
    : { data: [] as Array<{ trip_id: string; status: string }> };
  const passengersByTrip = new Map<string, number>();
  for (const row of passengerRows ?? []) {
    if (row.status !== "cancelled") {
      passengersByTrip.set(row.trip_id, (passengersByTrip.get(row.trip_id) ?? 0) + 1);
    }
  }

  const completed = trips.filter((trip) => trip.status === "completed");
  const cancelled = trips.filter((trip) => trip.status === "cancelled");
  const onTime = completed.filter((trip) => {
    const stops = stopMap.get(trip.id) ?? [];
    const last = stops.slice().sort((a, b) => b.sequence - a.sequence)[0];
    if (!last?.actual_arrival) return false;
    return new Date(last.actual_arrival).getTime() <= new Date(last.planned_arrival).getTime() + 5 * 60_000;
  });
  const onTimeRate = completed.length > 0 ? Math.round((onTime.length / completed.length) * 100) : null;

  const totalPassengers = [...passengersByTrip.values()].reduce((sum, value) => sum + value, 0);
  const averageLoad = completed.length > 0 ? Math.round(totalPassengers / completed.length) : 0;

  const byRoute = new Map<string, { trips: number; passengers: number; onTime: number; completed: number }>();
  for (const trip of trips) {
    const entry = byRoute.get(trip.route_id) ?? { trips: 0, passengers: 0, onTime: 0, completed: 0 };
    entry.trips += 1;
    entry.passengers += passengersByTrip.get(trip.id) ?? 0;
    if (trip.status === "completed") {
      entry.completed += 1;
      const stops = stopMap.get(trip.id) ?? [];
      const last = stops.slice().sort((a, b) => b.sequence - a.sequence)[0];
      if (last?.actual_arrival && new Date(last.actual_arrival).getTime() <= new Date(last.planned_arrival).getTime() + 5 * 60_000) {
        entry.onTime += 1;
      }
    }
    byRoute.set(trip.route_id, entry);
  }

  const exportHref = `/api/admin/reports?from=${from}&to=${to}${query.route ? `&route=${query.route}` : ""}`;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("reports")}
        description={t("reportsSubtitle")}
        action={
          <Link
            href={exportHref}
            prefetch={false}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold"
          >
            <Download className="h-4 w-4" aria-hidden />
            {t("exportCsv")}
          </Link>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-2">
        <Field label={t("fromDate")} htmlFor="from" className="w-44">
          <Input id="from" name="from" type="date" defaultValue={from} />
        </Field>
        <Field label={t("toDate")} htmlFor="to" className="w-44">
          <Input id="to" name="to" type="date" defaultValue={to} />
        </Field>
        <Field label={tc("route")} htmlFor="route" className="min-w-48">
          <select
            id="route"
            name="route"
            defaultValue={query.route ?? ""}
            className="flex min-h-12 w-full rounded-lg border border-input bg-card px-3 py-2 text-base"
          >
            <option value="">{tc("all")}</option>
            {routes.map((route) => (
              <option key={route.id} value={route.id}>
                {route.code} · {route.name}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit" variant="outline">
          <BarChart3 className="h-4 w-4" aria-hidden />
          {tc("search")}
        </Button>
      </form>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{t("trips")}</p>
          <p className="text-2xl font-bold tabular-nums">{trips.length}</p>
          <p className="text-xs text-muted-foreground">
            {completed.length} {ts("completed")} · {cancelled.length} {ts("cancelled")}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{t("onTime")}</p>
          <p className="text-2xl font-bold tabular-nums">{onTimeRate === null ? "—" : `${onTimeRate}%`}</p>
          <p className="text-xs text-muted-foreground">{onTime.length}/{completed.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{t("seatUtilization")}</p>
          <p className="text-2xl font-bold tabular-nums">{averageLoad}</p>
          <p className="text-xs text-muted-foreground">{t("passengersCount", { count: totalPassengers })}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{tc("date")}</p>
          <p className="text-sm font-bold">{formatDate(`${from}T00:00:00Z`, locale)}</p>
          <p className="text-xs text-muted-foreground">{formatDate(`${to}T00:00:00Z`, locale)}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("seatUtilization")}</CardTitle>
        </CardHeader>
        <CardContent>
          {byRoute.size === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noTrips")}</p>
          ) : (
            <ul className="space-y-2">
              {[...byRoute.entries()].map(([routeId, entry]) => {
                const route = routeMap.get(routeId);
                return (
                  <li key={routeId} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{route?.code}</span> · {route?.name ?? routeId}
                    </span>
                    <Badge variant="outline">
                      {entry.passengers} {tc("passengers")} / {entry.trips} {tc("trips")}
                    </Badge>
                    <Badge variant="success">
                      {entry.completed > 0 ? `${Math.round((entry.onTime / entry.completed) * 100)}%` : "—"}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {trips.length === 0 ? (
        <EmptyState title={t("noTrips")} description={t("reportsSubtitle")} />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{tc("date")}</Th>
                <Th>{tc("route")}</Th>
                <Th>{tc("departure")}</Th>
                <Th>{tc("status")}</Th>
                <Th>{tc("passengers")}</Th>
                <Th>{t("onTime")}</Th>
              </tr>
            </thead>
            <tbody>
              {trips.slice(0, 100).map((trip) => {
                const route = routeMap.get(trip.route_id);
                const stops = stopMap.get(trip.id) ?? [];
                const last = stops.slice().sort((a, b) => b.sequence - a.sequence)[0];
                const late =
                  last?.actual_arrival
                    ? new Date(last.actual_arrival).getTime() > new Date(last.planned_arrival).getTime() + 5 * 60_000
                    : null;
                return (
                  <tr key={trip.id}>
                    <Td>{formatDate(`${trip.trip_date}T00:00:00Z`, locale)}</Td>
                    <Td>
                      <span className="block font-medium">{route?.code}</span>
                      <span className="text-xs text-muted-foreground">
                        {locale === "bn" && route?.name_bn ? route.name_bn : route?.name}
                      </span>
                    </Td>
                    <Td>{formatTime(trip.planned_start, locale)}</Td>
                    <Td>
                      <TripStatusBadge status={trip.status} />
                    </Td>
                    <Td>{passengersByTrip.get(trip.id) ?? 0}</Td>
                    <Td>
                      {late === null ? (
                        "—"
                      ) : late ? (
                        <Badge variant="warning">{t("delayedTrips")}</Badge>
                      ) : (
                        <Badge variant="success">{t("onTime")}</Badge>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
