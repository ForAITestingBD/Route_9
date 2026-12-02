import { ArrowRight, Bus, Clock, MapPin, Phone, Armchair } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TripStatusBadge } from "@/components/trip/status-badge";
import { formatDate, formatTime } from "@/lib/format";
import type { TripCard } from "@/types/trip";

export async function TripCardView({
  trip,
  locale,
  href,
  actionLabel,
  showDriver = true,
}: {
  trip: TripCard;
  locale: string;
  href: string;
  actionLabel: string;
  showDriver?: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "employee" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const routeName = locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name;
  const myStop = trip.my_stop_id
    ? trip.stops.find((stop) => stop.id === trip.my_stop_id)
    : null;
  const stopName = myStop
    ? locale === "bn" && myStop.name_bn
      ? myStop.name_bn
      : myStop.name
    : null;

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{routeName}</p>
            <p className="text-xs text-muted-foreground">
              {trip.route.code} · {formatDate(trip.trip_date, locale)}
            </p>
          </div>
          <TripStatusBadge status={trip.status} />
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="flex items-start gap-1.5">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">{tc("departure")}</p>
              <p className="font-medium">{formatTime(trip.planned_start, locale)}</p>
            </div>
          </div>
          <div className="flex items-start gap-1.5">
            <Armchair className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">{t("seatLabel")}</p>
              <p className="font-medium">{trip.seat_number ?? "—"}</p>
            </div>
          </div>
          <div className="flex items-start gap-1.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">{t("pickupStop")}</p>
              <p className="font-medium">{stopName ?? "—"}</p>
            </div>
          </div>
          <div className="flex items-start gap-1.5">
            <Bus className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">{tc("bus")}</p>
              <p className="font-medium">{trip.vehicle.label}</p>
            </div>
          </div>
        </div>

        {showDriver && trip.driver.full_name ? (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <span className="min-w-0 truncate">
              <span className="text-muted-foreground">{t("driverLabel")}: </span>
              {trip.driver.full_name}
            </span>
            {trip.driver.phone ? (
              <a
                href={`tel:${trip.driver.phone}`}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-primary"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden />
                {t("callDriver")}
              </a>
            ) : null}
          </div>
        ) : null}

        <Link
          href={href}
          className={cn(buttonVariants({ variant: "default" }), "w-full")}
        >
          {actionLabel}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
