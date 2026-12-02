import { notFound } from "next/navigation";
import { ArrowLeft, Bus, MapPin, Phone, ShieldCheck, UserCog } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatTime } from "@/lib/format";
import type { ManifestRow, TripCard } from "@/types/trip";
import {
  cancelTripAction,
  grantTrackerAction,
  reassignTripAction,
  revokeTrackerAction,
  setPassengerStatusAction,
} from "@/lib/actions/admin/trips";
import { AdminFeedback } from "@/components/admin/feedback";
import { ConfirmSubmit, SubmitButton } from "@/components/admin/submit-button";
import { TripMap } from "@/components/map";
import { geometryToLngLat } from "@/types/trip";
import { TripStatusBadge, PassengerStatusBadge } from "@/components/trip/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/table";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminTripDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { locale, id } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const td = await getTranslations({ locale, namespace: "driver" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const ts = await getTranslations({ locale, namespace: "status" });

  const { data, error } = await session.supabase.rpc("get_my_trip", { p_trip_id: id });
  if (error || !data) notFound();
  const trip = data as unknown as TripCard;

  const [manifestResult, trackerResult, vehicleResult, driverResult] = await Promise.all([
    session.supabase.rpc("get_trip_manifest", { p_trip_id: id }),
    session.supabase
      .from("trip_trackers")
      .select("id, profile_id, granted_at, revoked_at")
      .eq("trip_id", id)
      .order("granted_at", { ascending: false }),
    session.supabase
      .from("vehicles")
      .select("id, label, registration_number, capacity")
      .eq("is_active", true)
      .order("label"),
    session.supabase
      .from("profiles")
      .select("id, full_name, employee_code")
      .eq("role", "driver")
      .eq("is_active", true)
      .order("full_name"),
  ]);

  const manifest = (manifestResult.data ?? []) as unknown as ManifestRow[];
  const trackers = trackerResult.data ?? [];
  const vehicles = vehicleResult.data ?? [];
  const drivers = driverResult.data ?? [];

  const trackerIds = trackers.map((row) => row.profile_id);
  const { data: trackerProfiles } = trackerIds.length
    ? await session.supabase
        .from("profiles")
        .select("id, full_name, employee_code")
        .in("id", trackerIds)
    : { data: [] as Array<{ id: string; full_name: string; employee_code: string }> };
  const profileMap = new Map((trackerProfiles ?? []).map((row) => [row.id, row]));

  const routeName = locale === "bn" && trip.route.name_bn ? trip.route.name_bn : trip.route.name;
  const canCancel = ["scheduled", "in_progress", "paused"].includes(trip.status);
  const boarded = manifest.filter((row) => row.status === "boarded").length;

  return (
    <div className="space-y-4">
      <Link href="/admin/trips" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        {tc("back")}
      </Link>

      <PageHeader
        title={routeName}
        description={`${formatDate(trip.trip_date, locale)} · ${formatTime(trip.planned_start, locale)} · ${trip.vehicle.label}`}
        action={<TripStatusBadge status={trip.status} />}
      />

      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="flex items-center gap-1 text-[11px] uppercase text-muted-foreground">
            <Bus className="h-3 w-3" aria-hidden /> {tc("bus")}
          </p>
          <p className="mt-0.5 font-bold">{trip.vehicle.label}</p>
          <p className="text-xs text-muted-foreground">{trip.vehicle.registration_number}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{tc("driver")}</p>
          <p className="mt-0.5 font-bold">{trip.driver.full_name || "—"}</p>
          {trip.driver.phone ? (
            <a href={`tel:${trip.driver.phone}`} className="text-xs text-primary underline">
              {trip.driver.phone}
            </a>
          ) : null}
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{t("passengersCount", { count: manifest.length })}</p>
          <p className="mt-0.5 font-bold">
            {boarded}/{manifest.length}
          </p>
          <p className="text-xs text-muted-foreground">{ts("boarded")}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] uppercase text-muted-foreground">{t("lastUpdate")}</p>
          <p className="mt-0.5 font-bold">
            {trip.live ? formatTime(trip.live.recorded_at, locale) : td("waitingForLocation")}
          </p>
          <p className="text-xs text-muted-foreground">{trip.live ? ts("sharing") : "—"}</p>
        </div>
      </div>

      <TripMap
        geometry={geometryToLngLat(trip.route.geometry)}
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
            : null
        }
        color={trip.route.color}
        height={320}
        ariaLabel={t("tracking")}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <UserCog className="h-4 w-4" aria-hidden />
              {t("reassign")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form action={reassignTripAction} className="space-y-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="trip_id" value={trip.id} />
              <Field label={tc("vehicle")} htmlFor="vehicle_id">
                <Select id="vehicle_id" name="vehicle_id" defaultValue={trip.vehicle.id} required>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.label} · {vehicle.registration_number} · {vehicle.capacity} {tc("seats")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={tc("driver")} htmlFor="driver_id">
                <Select id="driver_id" name="driver_id" defaultValue={drivers.find((driver) => driver.full_name === trip.driver.full_name)?.id ?? ""}>
                  <option value="">—</option>
                  {drivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.full_name} · {driver.employee_code}
                    </option>
                  ))}
                </Select>
              </Field>
              <SubmitButton>{tc("save")}</SubmitButton>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" aria-hidden />
              {t("grantTracker")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form action={grantTrackerAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="trip_id" value={trip.id} />
              <Field label={t("trackerCode")} htmlFor="employee_code" className="min-w-48 flex-1">
                <Input id="employee_code" name="employee_code" placeholder="APL1234" required />
              </Field>
              <SubmitButton variant="outline">{t("grantTracker")}</SubmitButton>
            </form>

            {trackers.length > 0 ? (
              <ul className="divide-y divide-border text-sm">
                {trackers.map((tracker) => {
                  const profile = profileMap.get(tracker.profile_id);
                  return (
                    <li key={tracker.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{profile?.full_name ?? tracker.profile_id}</span>
                        <span className="block text-xs text-muted-foreground">
                          {profile?.employee_code} · {tracker.revoked_at ? ts("ended") : ts("active")}
                        </span>
                      </span>
                      {!tracker.revoked_at ? (
                        <form action={revokeTrackerAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="trip_id" value={trip.id} />
                          <input type="hidden" name="profile_id" value={tracker.profile_id} />
                          <ConfirmSubmit
                            size="sm"
                            variant="ghost"
                            message={`${t("revokeTracker")}?`}
                          >
                            {t("revokeTracker")}
                          </ConfirmSubmit>
                        </form>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4" aria-hidden />
            {t("manifest")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {manifest.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noManifest")}</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {manifest.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {row.full_name} <span className="text-xs font-normal text-muted-foreground">{row.employee_code}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {tc("seat")} {row.seat_number} · {row.stop_name}
                    </span>
                  </span>
                  <PassengerStatusBadge status={row.status} />
                  {row.phone ? (
                    <a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 text-xs text-primary underline">
                      <Phone className="h-3 w-3" aria-hidden />
                      {row.phone}
                    </a>
                  ) : null}
                  {["scheduled"].includes(trip.status) || trip.status === "in_progress" ? (
                    <form action={setPassengerStatusAction} className="flex gap-1">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="trip_id" value={trip.id} />
                      <input type="hidden" name="employee_id" value={row.employee_id} />
                      <input
                        type="hidden"
                        name="status"
                        value={row.status === "boarded" ? "expected" : "boarded"}
                      />
                      <Button type="submit" size="sm" variant="outline">
                        {row.status === "boarded" ? ts("expected") : ts("boarded")}
                      </Button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canCancel ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("cancelTrip")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={cancelTripAction} className="space-y-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="trip_id" value={trip.id} />
              <Field label={t("cancelReason")} htmlFor="reason">
                <Textarea id="reason" name="reason" required minLength={3} maxLength={300} />
              </Field>
              <ConfirmSubmit variant="danger" message={t("cancelTrip") + "?"}>
                {t("cancelTrip")}
              </ConfirmSubmit>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {trip.status === "cancelled" && trip.cancel_reason ? (
        <Badge variant="danger">{trip.cancel_reason}</Badge>
      ) : null}
    </div>
  );
}
