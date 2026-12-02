import { CalendarClock, CalendarOff, Pencil } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { dhakaDateString, formatDate, weekdayLabels } from "@/lib/format";
import {
  deleteHolidayAction,
  saveHolidayAction,
  saveScheduleAction,
  toggleScheduleAction,
} from "@/lib/actions/admin/master";
import { AdminFeedback } from "@/components/admin/feedback";
import { ConfirmSubmit, SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field, Label } from "@/components/ui/label";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminSchedulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ edit?: string; saved?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const weekdays = weekdayLabels(locale);

  const [scheduleResult, routeResult, vehicleResult, profileResult, holidayResult] =
    await Promise.all([
      session.supabase
        .from("route_schedules")
        .select("*")
        .order("departure_time", { ascending: true }),
      session.supabase
        .from("routes")
        .select("id, code, name, name_bn, status")
        .order("name"),
      session.supabase
        .from("vehicles")
        .select("id, label, registration_number, capacity")
        .eq("is_active", true)
        .order("label"),
      session.supabase
        .from("profiles")
        .select("id, full_name, employee_code, role")
        .in("role", ["driver", "employee"])
        .eq("is_active", true)
        .order("full_name")
        .limit(500),
      session.supabase.from("holidays").select("*").order("date", { ascending: false }).limit(30),
    ]);

  const schedules = scheduleResult.data ?? [];
  const routes = routeResult.data ?? [];
  const vehicles = vehicleResult.data ?? [];
  const profiles = profileResult.data ?? [];
  const holidays = holidayResult.data ?? [];
  const routeMap = new Map(routes.map((route) => [route.id, route]));
  const vehicleMap = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));

  const editing = query.edit ? schedules.find((schedule) => schedule.id === query.edit) : null;
  const today = dhakaDateString();

  return (
    <div className="space-y-4">
      <PageHeader title={t("schedules")} description={t("schedulesSubtitle")} />
      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <CalendarClock className="h-4 w-4" aria-hidden />
            {editing ? `${tc("edit")}: ${editing.label}` : t("newSchedule")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {routes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noRoutes")}</p>
          ) : (
            <form action={saveScheduleAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input type="hidden" name="locale" value={locale} />
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <Field label={tc("route")} htmlFor="route_id">
                <Select id="route_id" name="route_id" defaultValue={editing?.route_id ?? routes[0]?.id} required>
                  {routes.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.code} · {locale === "bn" && route.name_bn ? route.name_bn : route.name}
                      {route.status !== "active" ? ` (${route.status})` : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("scheduleLabel")} htmlFor="label">
                <Input id="label" name="label" defaultValue={editing?.label ?? ""} required maxLength={80} />
              </Field>
              <Field label={t("departureTime")} htmlFor="departure_time">
                <Input
                  id="departure_time"
                  name="departure_time"
                  type="time"
                  defaultValue={editing?.departure_time?.slice(0, 5) ?? "07:30"}
                  required
                />
              </Field>
              <Field label={t("defaultVehicle")} htmlFor="default_vehicle_id">
                <Select id="default_vehicle_id" name="default_vehicle_id" defaultValue={editing?.default_vehicle_id ?? ""}>
                  <option value="">—</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.label} · {vehicle.registration_number} · {vehicle.capacity}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("defaultDriver")} htmlFor="default_driver_id">
                <Select id="default_driver_id" name="default_driver_id" defaultValue={editing?.default_driver_id ?? ""}>
                  <option value="">—</option>
                  {profiles
                    .filter((profile) => profile.role === "driver")
                    .map((profile) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.full_name} · {profile.employee_code}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label={t("defaultTracker")} htmlFor="default_tracker_id">
                <Select id="default_tracker_id" name="default_tracker_id" defaultValue={editing?.default_tracker_id ?? ""}>
                  <option value="">—</option>
                  {profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.full_name} · {profile.employee_code}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("validFrom")} htmlFor="valid_from">
                <Input id="valid_from" name="valid_from" type="date" defaultValue={editing?.valid_from ?? today} />
              </Field>
              <Field label={t("validTo")} htmlFor="valid_to">
                <Input id="valid_to" name="valid_to" type="date" defaultValue={editing?.valid_to ?? ""} />
              </Field>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>{t("weekdays")}</Label>
                <div className="flex flex-wrap gap-2">
                  {weekdays.map((day) => (
                    <label key={day.iso} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm">
                      <input
                        type="checkbox"
                        name="days_of_week"
                        value={day.iso}
                        defaultChecked={(editing?.days_of_week ?? [6, 7, 1, 2, 3, 4]).includes(day.iso)}
                        className="h-4 w-4"
                      />
                      {day.label}
                    </label>
                  ))}
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" name="is_active" defaultChecked={editing?.is_active ?? true} className="h-4 w-4" />
                {tc("active")}
              </label>
              <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
                <SubmitButton>{editing ? tc("save") : tc("create")}</SubmitButton>
                {editing ? (
                  <Link href="/admin/schedules" className="text-xs font-semibold text-primary underline">
                    {tc("cancel")}
                  </Link>
                ) : null}
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {schedules.length === 0 ? (
        <EmptyState title={t("noTrips")} description={t("schedulesSubtitle")} />
      ) : (
        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>{tc("route")}</Th>
                <Th>{t("scheduleLabel")}</Th>
                <Th>{t("weekdays")}</Th>
                <Th>{t("departureTime")}</Th>
                <Th>{tc("bus")}</Th>
                <Th>{tc("driver")}</Th>
                <Th>{tc("status")}</Th>
                <Th>{tc("actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((schedule) => {
                const route = routeMap.get(schedule.route_id);
                const vehicle = schedule.default_vehicle_id ? vehicleMap.get(schedule.default_vehicle_id) : null;
                const driver = schedule.default_driver_id ? profileMap.get(schedule.default_driver_id) : null;
                return (
                  <tr key={schedule.id}>
                    <Td>
                      <span className="font-medium">{route?.code}</span>
                      <span className="block text-xs text-muted-foreground">
                        {locale === "bn" && route?.name_bn ? route.name_bn : route?.name}
                      </span>
                    </Td>
                    <Td>{schedule.label}</Td>
                    <Td className="text-xs">
                      {schedule.days_of_week
                        .slice()
                        .sort((a, b) => a - b)
                        .map((day) => weekdays.find((item) => item.iso === day)?.label)
                        .join(", ")}
                    </Td>
                    <Td>{schedule.departure_time.slice(0, 5)}</Td>
                    <Td>{vehicle?.label ?? "—"}</Td>
                    <Td>{driver?.full_name ?? "—"}</Td>
                    <Td>
                      <Badge variant={schedule.is_active ? "success" : "muted"}>
                        {schedule.is_active ? tc("active") : tc("inactive")}
                      </Badge>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/schedules?edit=${schedule.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline"
                        >
                          <Pencil className="h-3 w-3" aria-hidden />
                          {tc("edit")}
                        </Link>
                        <form action={toggleScheduleAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={schedule.id} />
                          <input type="hidden" name="is_active" value={schedule.is_active ? "false" : "true"} />
                          <Button type="submit" size="sm" variant="ghost">
                            {schedule.is_active ? tc("inactive") : tc("active")}
                          </Button>
                        </form>
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <CalendarOff className="h-4 w-4" aria-hidden />
            {t("workingDays")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form action={saveHolidayAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="locale" value={locale} />
            <Field label={tc("date")} htmlFor="holiday_date">
              <Input id="holiday_date" name="date" type="date" required />
            </Field>
            <Field label={tc("name")} htmlFor="holiday_label" className="min-w-44 flex-1">
              <Input id="holiday_label" name="label" maxLength={80} />
            </Field>
            <SubmitButton variant="outline">{tc("create")}</SubmitButton>
          </form>
          {holidays.length > 0 ? (
            <ul className="divide-y divide-border text-sm">
              {holidays.map((holiday) => (
                <li key={holiday.date} className="flex items-center justify-between gap-2 py-1.5">
                  <span>
                    <span className="font-medium">{formatDate(`${holiday.date}T00:00:00Z`, locale)}</span>
                    <span className="ms-2 text-xs text-muted-foreground">{holiday.label}</span>
                  </span>
                  <form action={deleteHolidayAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="date" value={holiday.date} />
                    <ConfirmSubmit size="sm" variant="ghost" message={tc("delete") + "?"}>
                      {tc("delete")}
                    </ConfirmSubmit>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
