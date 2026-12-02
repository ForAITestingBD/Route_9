import {
  AlertTriangle,
  ArrowRight,
  Bus,
  CalendarDays,
  Map,
  MapPinned,
  Radio,
  Route as RouteIcon,
  Users,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { appConfig } from "@/lib/config";
import { dhakaDateString, formatLastSeen, formatTime, nowMs } from "@/lib/format";
import type { LiveAdminTrip } from "@/types/trip";
import { AdminFeedback } from "@/components/admin/feedback";
import { TripStatusBadge } from "@/components/trip/status-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const te = await getTranslations({ locale, namespace: "employee" });

  const today = dhakaDateString();
  const db = session.supabase;

  const [vehicles, routes, employees, todayTrips, liveTrips, assignments, employeeRows] =
    await Promise.all([
      db.from("vehicles").select("id", { count: "exact", head: true }).eq("is_active", true),
      db.from("routes").select("id", { count: "exact", head: true }).eq("status", "active"),
      db.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", true),
      db.from("trips").select("id", { count: "exact", head: true }).eq("trip_date", today),
      db.rpc("get_admin_live_trips"),
      db
        .from("route_assignments")
        .select("employee_id")
        .eq("status", "active"),
      db
        .from("profiles")
        .select("id, full_name, employee_code")
        .eq("role", "employee")
        .eq("is_active", true)
        .limit(1000),
    ]);

  const active = (liveTrips.data ?? []) as unknown as LiveAdminTrip[];
  const staleAfter = appConfig.eta.gpsStaleSeconds;
  const now = nowMs();
  const stale = active.filter(
    (trip) =>
      !trip.live || (now - new Date(trip.live.recorded_at).getTime()) / 1000 > staleAfter * 5,
  );
  const assigned = new Set((assignments.data ?? []).map((row) => row.employee_id));
  const unassigned = (employeeRows.data ?? []).filter((row) => !assigned.has(row.id));

  const stats = [
    {
      key: "activeVehicles",
      value: vehicles.count ?? 0,
      icon: Bus,
      href: "/admin/vehicles",
    },
    { key: "activeRoutes", value: routes.count ?? 0, icon: RouteIcon, href: "/admin/routes" },
    { key: "activeEmployees", value: employees.count ?? 0, icon: Users, href: "/admin/employees" },
    { key: "tripsToday", value: todayTrips.count ?? 0, icon: CalendarDays, href: "/admin/trips" },
    { key: "activeTripsNow", value: active.length, icon: Radio, href: "/admin/tracking" },
  ] as const;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("dashboard")}
        description={t("dashboardSubtitle")}
        action={
          <Link href="/admin/tracking" className={buttonVariants({ variant: "default" })}>
            <Map className="h-4 w-4" aria-hidden />
            {t("tracking")}
          </Link>
        }
      />

      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <section aria-labelledby="counts-heading">
        <h2 id="counts-heading" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("counts")}
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Link
                key={stat.key}
                href={stat.href}
                className="rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted/50"
              >
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {t(stat.key)}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{stat.value}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-1.5">
              <Radio className="h-4 w-4 text-primary" aria-hidden />
              {t("liveTrips")}
            </CardTitle>
            <Link href="/admin/tracking" className="text-xs font-semibold text-primary">
              {tc("viewAll")}
            </Link>
          </CardHeader>
          <CardContent>
            {active.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noActiveTrips")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {active.slice(0, 6).map((trip) => (
                  <li key={trip.id}>
                    <Link
                      href={`/admin/trips/${trip.id}`}
                      className="flex items-center gap-2 py-2.5 text-sm"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          {locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {trip.vehicle.label} · {formatTime(trip.planned_start, locale)} ·{" "}
                          {t("passengersCount", { count: trip.passenger_count })}
                        </span>
                      </span>
                      {trip.live ? (
                        <span className="text-right text-[11px] text-muted-foreground">
                          {formatLastSeen(trip.live.recorded_at, now)}
                        </span>
                      ) : (
                        <Badge variant="warning">{te("noSignal")}</Badge>
                      )}
                      <TripStatusBadge status={trip.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />
              {t("alerts")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {stale.length > 0 ? (
              <Alert variant="warning" title={`${t("gpsLost")} (${stale.length})`}>
                <ul className="space-y-0.5">
                  {stale.slice(0, 3).map((trip) => (
                    <li key={trip.id}>
                      <Link href={`/admin/trips/${trip.id}`} className="underline">
                        {locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Alert>
            ) : null}
            {unassigned.length > 0 ? (
              <Alert variant="info" title={`${t("unassignedEmployees")} (${unassigned.length})`}>
                <ul className="space-y-0.5">
                  {unassigned.slice(0, 4).map((employee) => (
                    <li key={employee.id}>
                      <Link href={`/admin/employees/${employee.id}`} className="underline">
                        {employee.full_name} · {employee.employee_code}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Alert>
            ) : null}
            {stale.length === 0 && unassigned.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noAlerts")}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link
          href="/admin/trips"
          className={cn(buttonVariants({ variant: "outline" }), "justify-between")}
        >
          <span className="inline-flex items-center gap-2">
            <MapPinned className="h-4 w-4" aria-hidden />
            {t("trips")}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
        <Link
          href="/admin/allocations"
          className={cn(buttonVariants({ variant: "outline" }), "justify-between")}
        >
          <span className="inline-flex items-center gap-2">
            <Users className="h-4 w-4" aria-hidden />
            {t("allocations")}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>

      <p className="text-xs text-muted-foreground">{t("scopeNote")}</p>
    </div>
  );
}
