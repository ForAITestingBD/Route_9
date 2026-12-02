import { Armchair, ArrowUp, CircleSlash } from "lucide-react";
import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireRole } from "@/lib/auth/session";
import { assignSeatAction, removeAssignmentAction } from "@/lib/actions/admin/allocations";
import { AdminFeedback } from "@/components/admin/feedback";
import { ConfirmSubmit, SubmitButton } from "@/components/admin/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, PageHeader, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { seatAt } from "@/lib/seat-layout";
import { parseSeatLayout } from "@/lib/validation/seat-layout";

export const dynamic = "force-dynamic";

export default async function AdminAllocationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    schedule?: string;
    seat?: string;
    employee?: string;
    saved?: string;
    error?: string;
  }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const session = await requireRole(locale, ["super_admin", "transport_admin"]);
  const t = await getTranslations({ locale, namespace: "admin" });
  const tc = await getTranslations({ locale, namespace: "common" });
  const ts = await getTranslations({ locale, namespace: "status" });

  const [scheduleResult, routeResult, vehicleResult, assignmentResult, profileResult] =
    await Promise.all([
      session.supabase
        .from("route_schedules")
        .select("*")
        .eq("is_active", true)
        .order("departure_time", { ascending: true }),
      session.supabase.from("routes").select("id, code, name, name_bn, status").order("name"),
      session.supabase
        .from("vehicles")
        .select("id, label, capacity, blocked_seats, seat_layout")
        .eq("is_active", true),
      session.supabase
        .from("route_assignments")
        .select("*")
        .eq("status", "active")
        .order("seat_number", { ascending: true }),
      session.supabase
        .from("profiles")
        .select("id, full_name, employee_code, department")
        .eq("role", "employee")
        .eq("is_active", true)
        .order("full_name")
        .limit(1000),
    ]);

  const schedules = scheduleResult.data ?? [];
  const routes = routeResult.data ?? [];
  const vehicles = vehicleResult.data ?? [];
  const allAssignments = assignmentResult.data ?? [];
  const employees = profileResult.data ?? [];

  const routeMap = new Map(routes.map((route) => [route.id, route]));
  const vehicleMap = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));

  const schedule = schedules.find((item) => item.id === query.schedule) ?? schedules[0] ?? null;
  const route = schedule ? routeMap.get(schedule.route_id) : null;
  const vehicle = schedule?.default_vehicle_id ? vehicleMap.get(schedule.default_vehicle_id) : null;

  const { data: stops } =
    schedule && route
      ? await session.supabase
          .from("stops")
          .select("id, name, name_bn, sequence")
          .eq("route_id", route.id)
          .order("sequence")
      : {
          data: [] as Array<{ id: string; name: string; name_bn: string | null; sequence: number }>,
        };

  const assignments = schedule
    ? allAssignments.filter((assignment) => assignment.schedule_id === schedule.id)
    : [];
  const occupied = new Map(assignments.map((assignment) => [assignment.seat_number, assignment]));
  const assignedEmployeeIds = new Set(allAssignments.map((assignment) => assignment.employee_id));
  const unassigned = employees.filter((employee) => !assignedEmployeeIds.has(employee.id));

  const seatParam = Number(query.seat);
  const selectedSeat = Number.isInteger(seatParam) && seatParam > 0 ? seatParam : null;
  const employeeParam =
    query.employee && employees.some((item) => item.id === query.employee) ? query.employee : "";
  const capacity = vehicle?.capacity ?? 0;
  const blocked = new Set(vehicle?.blocked_seats ?? []);
  const availableEmployees = unassigned.filter(
    (employee) => !assignments.some((assignment) => assignment.employee_id === employee.id),
  );
  const seatLayout = vehicle ? parseSeatLayout(vehicle.seat_layout, vehicle.capacity) : null;

  const seatTracks: string[] = [];
  if (seatLayout) {
    for (let column = 1; column <= seatLayout.columns; column += 1) {
      seatTracks.push("minmax(0, 1fr)");
      if (seatLayout.aisleAfter === column) seatTracks.push("1.25rem");
    }
  }
  const seatTrackFor = (column: number) => {
    if (!seatLayout || seatLayout.aisleAfter === null) return column;
    return column > seatLayout.aisleAfter ? column + 1 : column;
  };

  const renderSeat = (seat: number, style?: CSSProperties) => {
    const assignment = occupied.get(seat);
    const isBlocked = blocked.has(seat);
    const employee = assignment ? employeeMap.get(assignment.employee_id) : null;
    const isSelected = selectedSeat === seat;

    return (
      <Link
        key={seat}
        style={style}
        href={`/admin/allocations?schedule=${schedule?.id}&seat=${seat}`}
        aria-current={isSelected ? "true" : undefined}
        className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-lg border p-1.5 text-center text-xs ${
          isBlocked
            ? "border-border bg-muted text-muted-foreground"
            : assignment
              ? "border-success/40 bg-success/10 text-success"
              : isSelected
                ? "border-accent bg-accent/20 text-foreground ring-2 ring-accent"
                : "border-border bg-card hover:bg-muted/50"
        }`}
      >
        <span className="font-bold">{seat}</span>
        <span className="line-clamp-2 leading-tight">
          {isBlocked ? tc("none") : employee ? employee.full_name.split(" ")[0] : tc("select")}
        </span>
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t("allocations")} description={t("allocationsSubtitle")} />
      <AdminFeedback locale={locale} saved={query.saved} error={query.error} />

      {schedules.length === 0 ? (
        <EmptyState title={t("noTrips")} description={t("schedulesSubtitle")} />
      ) : (
        <>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <Field label={tc("schedule")} htmlFor="schedule" className="min-w-64 flex-1">
              <Select id="schedule" name="schedule" defaultValue={schedule?.id ?? ""}>
                {schedules.map((item) => {
                  const itemRoute = routeMap.get(item.route_id);
                  return (
                    <option key={item.id} value={item.id}>
                      {item.label} · {itemRoute?.code} · {item.departure_time.slice(0, 5)}
                    </option>
                  );
                })}
              </Select>
            </Field>
            <button
              type="submit"
              className="min-h-12 rounded-lg border border-border bg-card px-4 text-sm font-semibold"
            >
              {tc("select")}
            </button>
          </form>

          {!schedule || !route ? (
            <EmptyState title={t("noRoutes")} description={t("allocationsSubtitle")} />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    <Armchair className="h-4 w-4" aria-hidden />
                    {t("seatMap")}
                    <Badge variant="muted">{vehicle?.label ?? tc("notSet")}</Badge>
                    <Badge variant="outline">
                      {t("freeSeats", {
                        count: Math.max(0, capacity - assignments.length - blocked.size),
                      })}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-xs text-muted-foreground">{t("seatMapHint")}</p>
                  {capacity === 0 ? (
                    <p className="text-sm text-warning">
                      {t("defaultVehicle")}: {tc("notSet")}
                    </p>
                  ) : seatLayout ? (
                    <div className="overflow-x-auto pb-1">
                      <div className="mx-auto min-w-[18rem] max-w-md">
                        <p className="mb-2 flex items-center justify-center gap-1 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                          <ArrowUp className="h-3 w-3" aria-hidden />
                          {t("frontOfVehicle")}
                        </p>
                        <div
                          className="grid gap-2 rounded-2xl border-2 border-border bg-muted/20 p-3"
                          style={{
                            gridTemplateColumns: seatTracks.join(" "),
                            gridTemplateRows: `repeat(${seatLayout.rows}, minmax(4rem, auto))`,
                          }}
                        >
                          {Array.from({ length: seatLayout.rows }, (_, rowIndex) =>
                            Array.from({ length: seatLayout.columns }, (_, columnIndex) => {
                              const row = rowIndex + 1;
                              const column = columnIndex + 1;
                              const seat = seatAt(seatLayout, row, column);
                              const style = {
                                gridColumn: seatTrackFor(column),
                                gridRow: row,
                              };
                              return seat ? (
                                renderSeat(seat.number, style)
                              ) : (
                                <div
                                  key={`${row}:${column}`}
                                  style={style}
                                  aria-hidden
                                  className="min-h-16 rounded-lg border border-dashed border-border/50"
                                />
                              );
                            }),
                          )}
                        </div>
                        {seatLayout.aisleAfter !== null ? (
                          <p className="mt-2 text-center text-xs text-muted-foreground">
                            {t("aisleAfter", { column: seatLayout.aisleAfter })}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {Array.from({ length: capacity }, (_, index) => index + 1).map((seat) =>
                        renderSeat(seat),
                      )}
                    </div>
                  )}

                  <form action={assignSeatAction} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="schedule_id" value={schedule.id} />
                    <Field label={t("seatNumber")} htmlFor="seat_number">
                      <Input
                        id="seat_number"
                        name="seat_number"
                        type="number"
                        min={1}
                        max={capacity || 120}
                        defaultValue={selectedSeat ?? ""}
                        required
                      />
                    </Field>
                    <Field label={t("pickupStop")} htmlFor="pickup_stop_id">
                      <Select id="pickup_stop_id" name="pickup_stop_id" required>
                        {(stops ?? []).map((stop) => (
                          <option key={stop.id} value={stop.id}>
                            {stop.sequence}.{" "}
                            {locale === "bn" && stop.name_bn ? stop.name_bn : stop.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={tc("employee")} htmlFor="employee_id" className="sm:col-span-2">
                      <Select
                        id="employee_id"
                        name="employee_id"
                        defaultValue={employeeParam}
                        required
                      >
                        <option value="">{tc("select")}</option>
                        {availableEmployees.map((employee) => (
                          <option key={employee.id} value={employee.id}>
                            {employee.full_name} · {employee.employee_code}
                            {employee.department ? ` · ${employee.department}` : ""}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <div className="sm:col-span-2">
                      <SubmitButton disabled={availableEmployees.length === 0}>
                        {t("assignSeat")}
                      </SubmitButton>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>
                    {t("unassigned")} ({unassigned.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {unassigned.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{tc("noData")}</p>
                  ) : (
                    <ul className="max-h-[420px] divide-y divide-border overflow-y-auto text-sm">
                      {unassigned.slice(0, 80).map((employee) => (
                        <li
                          key={employee.id}
                          className="flex items-center justify-between gap-2 py-1.5"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{employee.full_name}</span>
                            <span className="block text-xs text-muted-foreground">
                              {employee.employee_code}
                              {employee.department ? ` · ${employee.department}` : ""}
                            </span>
                          </span>
                          <Link
                            href={`/admin/allocations?schedule=${schedule.id}&employee=${employee.id}`}
                            className="shrink-0 text-xs font-semibold text-primary underline"
                          >
                            {t("assignSeat")}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {schedule ? (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>{tc("seat")}</Th>
                    <Th>{tc("employee")}</Th>
                    <Th>{t("pickupStop")}</Th>
                    <Th>{tc("status")}</Th>
                    <Th>{tc("actions")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.length === 0 ? (
                    <tr>
                      <Td colSpan={5} className="text-center text-sm text-muted-foreground">
                        {tc("noData")}
                      </Td>
                    </tr>
                  ) : (
                    assignments.map((assignment) => {
                      const employee = employeeMap.get(assignment.employee_id);
                      const stop = (stops ?? []).find(
                        (item) => item.id === assignment.pickup_stop_id,
                      );
                      return (
                        <tr key={assignment.id}>
                          <Td className="font-bold">{assignment.seat_number}</Td>
                          <Td>
                            <span className="block font-medium">{employee?.full_name ?? "—"}</span>
                            <span className="text-xs text-muted-foreground">
                              {employee?.employee_code}
                            </span>
                          </Td>
                          <Td>
                            {stop
                              ? locale === "bn" && stop.name_bn
                                ? stop.name_bn
                                : stop.name
                              : "—"}
                          </Td>
                          <Td>
                            <Badge variant="success">{ts("active")}</Badge>
                          </Td>
                          <Td>
                            <form action={removeAssignmentAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="assignment_id" value={assignment.id} />
                              <input type="hidden" name="schedule_id" value={schedule.id} />
                              <ConfirmSubmit size="sm" variant="ghost" message={tc("delete") + "?"}>
                                <CircleSlash className="h-3.5 w-3.5" aria-hidden />
                                {tc("delete")}
                              </ConfirmSubmit>
                            </form>
                          </Td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </TableWrap>
          ) : null}
        </>
      )}
    </div>
  );
}
