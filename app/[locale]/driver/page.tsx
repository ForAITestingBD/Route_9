import { CalendarDays, History, MapPin, Radio } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import { formatTime } from "@/lib/format";
import type { DriverTripsPayload } from "@/types/trip";
import { TripCardView } from "@/components/trip/trip-card-view";
import { TripStatusBadge } from "@/components/trip/status-badge";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function DriverDashboard({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "driver" });
  const te = await getTranslations({ locale, namespace: "employee" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data, error } = await session.supabase.rpc("get_my_driver_trips");
  if (error) {
    return <Alert variant="danger" title={tc("error")}>{error.message}</Alert>;
  }

  const payload = (data ?? { today: "", trips: [] }) as unknown as DriverTripsPayload;
  const active = payload.trips.find((trip) => trip.status === "in_progress" || trip.status === "paused");
  const today = payload.trips.filter((trip) => trip.trip_date === payload.today);
  const upcoming = payload.trips.filter(
    (trip) => trip.trip_date > payload.today && trip.status === "scheduled",
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("dashboardTitle")}
        description={t("dashboardSubtitle")}
        action={
          <Link href="/driver/history" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <History className="h-4 w-4" aria-hidden />
            {t("history")}
          </Link>
        }
      />

      {active ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-semibold">
                <Radio className="h-4 w-4 text-primary" aria-hidden />
                {t("activeTripTitle")}
              </p>
              <TripStatusBadge status={active.status} />
            </div>
            <div>
              <p className="text-lg font-bold">
                {locale === "bn" && active.route.name_bn ? active.route.name_bn : active.route.name}
              </p>
              <p className="text-sm text-muted-foreground">
                {active.vehicle.label} · {formatTime(active.planned_start, locale)}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              {t("passengerCount", { count: active.passenger_count ?? 0 })}
            </div>
            <Link
              href={`/driver/trips/${active.id}`}
              className={buttonVariants({ variant: "default" }) + " w-full"}
            >
              {t("activeTripTitle")}
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="today-trips" className="space-y-2">
        <h2 id="today-trips" className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <CalendarDays className="h-4 w-4" aria-hidden />
          {t("todayTrips")}
        </h2>
        {today.length === 0 ? (
          <EmptyState title={t("noTripsToday")} description={t("startHint")} />
        ) : (
          <ul className="space-y-2">
            {today.map((trip) => (
              <li key={trip.id}>
                <TripCardView
                  trip={trip}
                  locale={locale}
                  href={`/driver/trips/${trip.id}`}
                  actionLabel={trip.status === "scheduled" ? t("startTrip") : te("trackLive")}
                  showDriver={false}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {upcoming.length > 0 ? (
        <section aria-labelledby="upcoming-trips" className="space-y-2">
          <h2 id="upcoming-trips" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {tc("next")}
          </h2>
          <ul className="space-y-2">
            {upcoming.map((trip) => (
              <li key={trip.id}>
                <TripCardView
                  trip={trip}
                  locale={locale}
                  href={`/driver/trips/${trip.id}`}
                  actionLabel={tc("viewDetails")}
                  showDriver={false}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Alert variant="info" title={t("consentTitle")}>
        {t("locationOnlyVehicle")}
      </Alert>
    </div>
  );
}
