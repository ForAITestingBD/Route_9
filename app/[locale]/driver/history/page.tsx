import { CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/lib/auth/session";
import { formatDate, formatTime } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/ui/table";
import { TripStatusBadge } from "@/components/trip/status-badge";

export const dynamic = "force-dynamic";

export default async function DriverHistoryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await requireSession(locale);
  const t = await getTranslations({ locale, namespace: "driver" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const { data: trips } = await session.supabase
    .from("trips")
    .select("*")
    .eq("driver_id", session.userId)
    .order("trip_date", { ascending: false })
    .limit(60);

  const routeIds = [...new Set((trips ?? []).map((trip) => trip.route_id))];
  const { data: routes } = routeIds.length
    ? await session.supabase.from("routes").select("id, code, name, name_bn").in("id", routeIds)
    : { data: [] };
  const routeMap = new Map((routes ?? []).map((route) => [route.id, route]));

  return (
    <div className="space-y-4">
      <PageHeader title={t("history")} description={t("dashboardSubtitle")} />
      {(trips ?? []).length === 0 ? (
        <EmptyState title={t("noTripsToday")} />
      ) : (
        <ul className="space-y-2">
          {(trips ?? []).map((trip) => {
            const route = routeMap.get(trip.route_id);
            return (
              <li key={trip.id}>
                <Link
                  href={`/driver/trips/${trip.id}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <CalendarDays className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {locale === "bn" && route?.name_bn ? route.name_bn : route?.name ?? tc("trip")}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDate(trip.trip_date, locale)} · {formatTime(trip.planned_start, locale)}
                    </span>
                  </span>
                  <TripStatusBadge status={trip.status} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
