import { CalendarDays, MapPinned } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { addDays, dhakaDateString, formatTime } from "@/lib/format";
import { generateTripsAction } from "@/lib/actions/admin/trips";
import { AdminFeedback } from "@/components/admin/feedback";
import { SubmitButton } from "@/components/admin/submit-button";
import { TripStatusBadge } from "@/components/trip/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Select } from "@/components/ui/input";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminTripsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ date?: string; status?: string; saved?: string; error?: string; count?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const ts = await getTranslations({ locale, namespace: "status" });

  const today = dhakaDateString();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(query.date ?? "") ? query.date! : today;
  const status = ["scheduled", "in_progress", "paused", "completed", "cancelled"].includes(
    query.status ?? "",
  )
    ? query.status!
    : "all";

  let tripsQuery = session.supabase
    .from("trips")
    .select("*")
    .eq("trip_date", date)
    .order("planned_start", { ascending: true })
    .limit(200);
  if (status !== "all") tripsQuery = tripsQuery.eq("status", status as never);

  const { data: trips } = await tripsQuery;
  const routeIds = [...new Set((trips ?? []).map((trip) => trip.route_id))];
  const vehicleIds = [...new Set((trips ?? []).map((trip) => trip.vehicle_id))];
  const driverIds = [...new Set((trips ?? []).map((trip) => trip.driver_id))];

  const [routes, vehicles, drivers] = await Promise.all([
    routeIds.length
      ? session.supabase.from("routes").select("id, code, name, name_bn").in("id", routeIds)
      : Promise.resolve({ data: [] as Array<{ id: string; code: string; name: string; name_bn: string | null }> }),
    vehicleIds.length
      ? session.supabase.from("vehicles").select("id, label, capacity").in("id", vehicleIds)
      : Promise.resolve({ data: [] as Array<{ id: string; label: string; capacity: number }> }),
    driverIds.length
      ? session.supabase.from("profiles").select("id, full_name").in("id", driverIds)
      : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
  ]);

  const routeMap = new Map((routes.data ?? []).map((route) => [route.id, route]));
  const vehicleMap = new Map((vehicles.data ?? []).map((vehicle) => [vehicle.id, vehicle]));
  const driverMap = new Map((drivers.data ?? []).map((driver) => [driver.id, driver]));

  return (
    <div className="space-y-4">
      <PageHeader title={t("trips")} description={t("tripsSubtitle")} />

      <AdminFeedback
        locale={locale}
        saved={query.saved}
        error={query.error}
        count={query.count}
      />

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
          <CalendarDays className="h-4 w-4" aria-hidden />
          {t("generateTrips")}
        </h2>
        <form action={generateTripsAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="locale" value={locale} />
          <Field label={t("fromDate")} htmlFor="from_date">
            <Input id="from_date" name="from_date" type="date" defaultValue={today} required />
          </Field>
          <Field label={t("toDate")} htmlFor="to_date">
            <Input id="to_date" name="to_date" type="date" defaultValue={addDays(today, 3)} required />
          </Field>
          <SubmitButton pendingLabel={tc("creating")}>{t("generate")}</SubmitButton>
        </form>
      </section>

      <form method="get" className="flex flex-wrap items-end gap-2">
        <Field label={tc("date")} htmlFor="date" className="w-44">
          <Input id="date" name="date" type="date" defaultValue={date} />
        </Field>
        <Field label={tc("status")} htmlFor="status" className="w-44">
          <Select id="status" name="status" defaultValue={status}>
            <option value="all">{tc("all")}</option>
            <option value="scheduled">{ts("scheduled")}</option>
            <option value="in_progress">{ts("in_progress")}</option>
            <option value="paused">{ts("paused")}</option>
            <option value="completed">{ts("completed")}</option>
            <option value="cancelled">{ts("cancelled")}</option>
          </Select>
        </Field>
        <Button type="submit" variant="outline">
          {tc("search")}
        </Button>
        <Link href={`/admin/trips?date=${addDays(date, -1)}`} className="text-xs font-semibold text-primary">
          {tc("previous")}
        </Link>
        <Link href={`/admin/trips?date=${addDays(date, 1)}`} className="text-xs font-semibold text-primary">
          {tc("next")}
        </Link>
      </form>

      {(trips ?? []).length === 0 ? (
        <EmptyState
          title={t("noTrips")}
          description={t("tripsSubtitle")}
          action={
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MapPinned className="h-3.5 w-3.5" aria-hidden /> {date}
            </span>
          }
        />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{tc("departure")}</Th>
                <Th>{tc("route")}</Th>
                <Th>{tc("bus")}</Th>
                <Th>{tc("driver")}</Th>
                <Th>{tc("status")}</Th>
                <Th>{tc("actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {(trips ?? []).map((trip) => {
                const route = routeMap.get(trip.route_id);
                const vehicle = vehicleMap.get(trip.vehicle_id);
                const driver = driverMap.get(trip.driver_id);
                return (
                  <tr key={trip.id}>
                    <Td className="whitespace-nowrap font-medium">{formatTime(trip.planned_start, locale)}</Td>
                    <Td>
                      <span className="block font-medium">
                        {route ? (locale === "bn" && route.name_bn ? route.name_bn : route.name) : "—"}
                      </span>
                      <span className="text-xs text-muted-foreground">{route?.code}</span>
                    </Td>
                    <Td>{vehicle?.label ?? "—"}</Td>
                    <Td>{driver?.full_name ?? "—"}</Td>
                    <Td>
                      <TripStatusBadge status={trip.status} />
                    </Td>
                    <Td>
                      <Link
                        href={`/admin/trips/${trip.id}`}
                        className="text-xs font-semibold text-primary underline"
                      >
                        {tc("viewDetails")}
                      </Link>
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
