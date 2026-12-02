import { Bell, CalendarDays, MapPin, Route as RouteIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import { formatDate, formatTime } from "@/lib/format";
import type { TodayPayload } from "@/types/trip";
import { TripCardView } from "@/components/trip/trip-card-view";
import { TripStatusBadge } from "@/components/trip/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/table";
import { Alert } from "@/components/ui/alert";

export const dynamic = "force-dynamic";

export default async function EmployeeDashboard({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "employee" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data, error } = await session.supabase.rpc("get_my_today");
  if (error) {
    return <Alert variant="danger" title={tc("error")}>{error.message}</Alert>;
  }

  const payload = (data ?? { today: "", trips: [], tracking: [], notices: [] }) as unknown as TodayPayload;
  const today = payload.today;

  const upcoming = [...payload.trips, ...payload.tracking]
    .filter((trip) => trip.status !== "completed" && trip.status !== "cancelled")
    .sort((a, b) => new Date(a.planned_start).getTime() - new Date(b.planned_start).getTime())[0];

  const todayTrips = payload.trips.filter((trip) => trip.trip_date === today);
  const unreadNotices = payload.notices.filter((notice) => !notice.read_at);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("greeting", { name: session.profile.full_name.split(" ")[0] })}
        description={t("dashboardSubtitle")}
      />

      {!upcoming ? (
        <EmptyState
          title={t("noUpcoming")}
          description={t("noUpcomingHelp")}
          action={
            <Link href="/employee/my-route" className="text-sm font-semibold text-primary underline">
              {t("myRoute")}
            </Link>
          }
        />
      ) : (
        <section aria-labelledby="next-trip-heading" className="space-y-2">
          <h2 id="next-trip-heading" className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <CalendarDays className="h-4 w-4" aria-hidden />
            {t("nextTrip")}
          </h2>
          <TripCardView
            trip={upcoming}
            locale={locale}
            href={`/employee/trips/${upcoming.id}`}
            actionLabel={upcoming.status === "in_progress" ? t("trackLive") : t("rideDetails")}
          />
        </section>
      )}

      <section aria-labelledby="today-heading" className="space-y-2">
        <h2 id="today-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("todayTrips")}
        </h2>
        {todayTrips.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-card p-4 text-sm text-muted-foreground">
            {t("noTodayTrips")}
          </p>
        ) : (
          <ul className="space-y-2">
            {todayTrips.map((trip) => (
              <li key={trip.id}>
                <Link
                  href={`/employee/trips/${trip.id}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted/40"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <RouteIcon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatTime(trip.planned_start, locale)} · {tc("seat")} {trip.seat_number ?? "—"}
                    </span>
                  </span>
                  <TripStatusBadge status={trip.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {payload.tracking.length > 0 ? (
        <section aria-labelledby="tracking-heading" className="space-y-2">
          <h2 id="tracking-heading" className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <MapPin className="h-4 w-4" aria-hidden />
            {t("liveTracking")}
          </h2>
          <ul className="space-y-2">
            {payload.tracking.map((trip) => (
              <li key={trip.id}>
                <Link
                  href={`/employee/trips/${trip.id}`}
                  className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDate(trip.trip_date, locale)} · {formatTime(trip.planned_start, locale)}
                    </span>
                  </span>
                  <TripStatusBadge status={trip.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-1.5">
            <Bell className="h-4 w-4" aria-hidden />
            {t("notices")}
          </CardTitle>
          {unreadNotices.length > 0 ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
              {unreadNotices.length}
            </span>
          ) : null}
        </CardHeader>
        <CardContent>
          {payload.notices.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noNotices")}</p>
          ) : (
            <ul className="space-y-2">
              {payload.notices.map((notice) => (
                <li key={notice.id} className="rounded-lg border border-border p-2.5">
                  <p className="text-sm font-semibold">{notice.title}</p>
                  {notice.body ? <p className="text-xs text-muted-foreground">{notice.body}</p> : null}
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {formatDate(notice.created_at, locale)} · {formatTime(notice.created_at, locale)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <p className="text-center text-[11px] text-muted-foreground">{t("privacyFoot")}</p>
    </div>
  );
}
