"use server";

import { redirect } from "next/navigation";
import type { SessionContext } from "@/lib/auth/session";
import { fetchRouteGeometry } from "@/lib/routing/osrm";
import { geometryToLngLat } from "@/types/trip";
import {
  adminPath,
  backTo,
  dbErrorKey,
  fail,
  formBoolean,
  formList,
  formNumber,
  formOptional,
  formString,
  isUuid,
  revalidateAdmin,
  requireAdminAction,
  saved,
} from "@/lib/actions/admin/shared";
import type { OfficeType, RouteDirection, RouteStatus, VehicleType } from "@/types/database";

async function recalculateRoute(session: SessionContext, routeId: string) {
  const { data: stops } = await session.supabase
    .from("stops")
    .select("id, latitude, longitude, sequence")
    .eq("route_id", routeId)
    .order("sequence", { ascending: true });

  if (!stops || stops.length < 2) {
    await session.supabase
      .from("routes")
      .update({
        geometry: null,
        distance_m: 0,
        geometry_source: "straight_line",
        geometry_updated_at: new Date().toISOString(),
      })
      .eq("id", routeId);
    return "straight_line" as const;
  }

  const result = await fetchRouteGeometry(stops);

  await session.supabase
    .from("routes")
    .update({
      geometry: result.geometry,
      distance_m: result.distanceM,
      geometry_source: result.source,
      geometry_updated_at: new Date().toISOString(),
    })
    .eq("id", routeId);

  for (let index = 0; index < result.legs.length; index += 1) {
    const leg = result.legs[index];
    const stop = stops[index + 1];
    if (!stop) continue;
    await session.supabase
      .from("stops")
      .update({ leg_distance_m: leg.distanceM, leg_duration_s: leg.durationS })
      .eq("id", stop.id);
  }

  return result.source;
}

// ── offices ──────────────────────────────────────────────────────────────────

export async function saveOfficeAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  const code = formString(formData, "code").toUpperCase();
  const name = formString(formData, "name");
  const type = (formString(formData, "type") || "branch") as OfficeType;
  const latitude = formNumber(formData, "latitude");
  const longitude = formNumber(formData, "longitude");

  if (!/^[A-Z0-9][A-Z0-9_-]{1,15}$/.test(code) || name.length < 2 || name.length > 120) {
    fail(locale, "/offices", "invalidInput");
  }
  if ((latitude === null) !== (longitude === null)) fail(locale, "/offices", "invalidInput");

  const payload = {
    code,
    name,
    name_bn: formOptional(formData, "name_bn"),
    type,
    address: formOptional(formData, "address"),
    latitude,
    longitude,
    geofence_radius_m: Math.round(formNumber(formData, "geofence_radius_m", 300) ?? 300),
    is_active: formBoolean(formData, "is_active"),
  };

  const query = isUuid(id)
    ? session.supabase.from("offices").update(payload).eq("id", id)
    : session.supabase.from("offices").insert(payload);
  const { error } = await query;

  if (error) fail(locale, "/offices", dbErrorKey(error.message));
  revalidateAdmin(["/offices", "/"]);
  saved(locale, "/offices");
}

export async function toggleOfficeAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  const active = formBoolean(formData, "is_active");
  if (!isUuid(id)) fail(locale, "/offices", "notFound");

  const { error } = await session.supabase
    .from("offices")
    .update({ is_active: active })
    .eq("id", id);
  if (error) fail(locale, "/offices", dbErrorKey(error.message));
  revalidateAdmin(["/offices"]);
  saved(locale, "/offices");
}

// ── vehicles ─────────────────────────────────────────────────────────────────

function parseBlockedSeats(raw: string, capacity: number): number[] | null {
  if (!raw) return [];
  const seats = raw
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number);
  if (seats.some((seat) => !Number.isInteger(seat) || seat < 1 || seat > capacity)) return null;
  return [...new Set(seats)].sort((a, b) => a - b);
}

export async function saveVehicleAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  const registration = formString(formData, "registration_number");
  const label = formString(formData, "label");
  const capacity = Math.round(formNumber(formData, "capacity", 0) ?? 0);
  const blocked = parseBlockedSeats(formString(formData, "blocked_seats"), capacity);

  if (
    registration.length < 3 ||
    label.length < 1 ||
    capacity < 1 ||
    capacity > 120 ||
    blocked === null
  ) {
    fail(locale, "/vehicles", "invalidInput");
  }
  if (blocked.length >= capacity) fail(locale, "/vehicles", "blockedSeat");

  let capacityChanged = false;
  if (isUuid(id)) {
    const { data: current } = await session.supabase
      .from("vehicles")
      .select("capacity")
      .eq("id", id)
      .maybeSingle();
    capacityChanged = Boolean(current && current.capacity !== capacity);
  }

  const payload = {
    registration_number: registration,
    label,
    type: (formString(formData, "type") || "bus") as VehicleType,
    capacity,
    blocked_seats: blocked,
    is_active: formBoolean(formData, "is_active"),
    ...(capacityChanged ? { seat_layout: {} } : {}),
  };

  const query = isUuid(id)
    ? session.supabase.from("vehicles").update(payload).eq("id", id)
    : session.supabase.from("vehicles").insert(payload);
  const { error } = await query;
  if (error) fail(locale, "/vehicles", dbErrorKey(error.message));

  revalidateAdmin([
    "/vehicles",
    ...(isUuid(id) ? [`/vehicles/${id}/seats`] : []),
    "/allocations",
    "/",
  ]);
  saved(locale, "/vehicles");
}

export async function toggleVehicleAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  if (!isUuid(id)) fail(locale, "/vehicles", "notFound");

  const { error } = await session.supabase
    .from("vehicles")
    .update({ is_active: formBoolean(formData, "is_active") })
    .eq("id", id);
  if (error) fail(locale, "/vehicles", dbErrorKey(error.message));
  revalidateAdmin(["/vehicles"]);
  saved(locale, "/vehicles");
}

// ── routes & stops ───────────────────────────────────────────────────────────

export async function saveRouteAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  const code = formString(formData, "code").toUpperCase();
  const name = formString(formData, "name");
  const officeId = formString(formData, "destination_office_id");
  const color = formString(formData, "color") || "#0f766e";

  if (!/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(code) || name.length < 2 || !isUuid(officeId)) {
    fail(locale, "/routes", "invalidInput");
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) fail(locale, "/routes", "invalidInput");

  const payload = {
    code,
    name,
    name_bn: formOptional(formData, "name_bn"),
    destination_office_id: officeId,
    direction: (formString(formData, "direction") || "to_office") as RouteDirection,
    status: (formString(formData, "status") || "draft") as RouteStatus,
    color,
  };

  if (isUuid(id)) {
    const { error } = await session.supabase.from("routes").update(payload).eq("id", id);
    if (error) fail(locale, `/routes/${id}`, dbErrorKey(error.message));
    revalidateAdmin(["/routes", `/routes/${id}`]);
    saved(locale, `/routes/${id}`);
  }

  const { data, error } = await session.supabase
    .from("routes")
    .insert(payload)
    .select("id")
    .single();
  if (error || !data) fail(locale, "/routes", dbErrorKey(error?.message ?? ""));
  revalidateAdmin(["/routes"]);
  redirect(adminPath(locale, `/routes/${data.id}`));
}

export async function saveStopAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  const routeId = formString(formData, "route_id");
  const name = formString(formData, "name");
  const latitude = formNumber(formData, "latitude");
  const longitude = formNumber(formData, "longitude");
  const sequence = Math.round(formNumber(formData, "sequence", 0) ?? 0);

  if (!isUuid(routeId) || name.length < 2 || latitude === null || longitude === null) {
    fail(locale, `/routes/${routeId || ""}`, "invalidInput");
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    fail(locale, `/routes/${routeId}`, "invalidInput");
  }

  const payload = {
    route_id: routeId,
    name,
    name_bn: formOptional(formData, "name_bn"),
    latitude,
    longitude,
    sequence,
    offset_min: Math.max(0, Math.round(formNumber(formData, "offset_min", 0) ?? 0)),
    dwell_s: Math.max(0, Math.round(formNumber(formData, "dwell_s", 30) ?? 30)),
  };

  const query = isUuid(id)
    ? session.supabase.from("stops").update(payload).eq("id", id)
    : session.supabase.from("stops").insert(payload);
  const { error } = await query;
  if (error) fail(locale, `/routes/${routeId}`, dbErrorKey(error.message));

  await recalculateRoute(session, routeId);
  revalidateAdmin(["/routes", `/routes/${routeId}`, "/schedules", "/allocations"]);
  redirect(adminPath(locale, `/routes/${routeId}?saved=1`));
}

export async function deleteStopAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  const routeId = formString(formData, "route_id");
  if (!isUuid(id) || !isUuid(routeId)) fail(locale, "/routes", "notFound");

  const { error } = await session.supabase.from("stops").delete().eq("id", id);
  if (error) fail(locale, `/routes/${routeId}`, dbErrorKey(error.message));

  await recalculateRoute(session, routeId);
  revalidateAdmin(["/routes", `/routes/${routeId}`, "/schedules", "/allocations"]);
  redirect(adminPath(locale, `/routes/${routeId}?saved=1`));
}

export async function recalcRouteAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const routeId = formString(formData, "route_id");
  if (!isUuid(routeId)) fail(locale, "/routes", "notFound");

  const source = await recalculateRoute(session, routeId);
  revalidateAdmin(["/routes", `/routes/${routeId}`]);
  redirect(adminPath(locale, `/routes/${routeId}?saved=1&geo=${source}`));
}

export async function cloneReverseRouteAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const routeId = formString(formData, "route_id");
  if (!isUuid(routeId)) fail(locale, "/routes", "notFound");

  const { data: source } = await session.supabase
    .from("routes")
    .select("*")
    .eq("id", routeId)
    .maybeSingle();
  if (!source) fail(locale, "/routes", "notFound");

  const { data: sourceStops } = await session.supabase
    .from("stops")
    .select("*")
    .eq("route_id", routeId)
    .order("sequence", { ascending: true });
  if (!sourceStops || sourceStops.length < 2) fail(locale, `/routes/${routeId}`, "invalidInput");

  let code = `${source.code}-R`.slice(0, 24);
  let suffix = 2;
  while (true) {
    const { data: clash } = await session.supabase
      .from("routes")
      .select("id")
      .eq("code", code)
      .maybeSingle();
    if (!clash) break;
    code = `${source.code.slice(0, 20)}-R${suffix}`;
    suffix += 1;
  }

  const reversed = [...sourceStops].reverse();
  const sourceGeometry = geometryToLngLat(source.geometry).reverse();

  const { data: created, error } = await session.supabase
    .from("routes")
    .insert({
      code,
      name: `${source.name} (reverse)`,
      name_bn: source.name_bn,
      destination_office_id: source.destination_office_id,
      direction: source.direction === "to_office" ? "from_office" : "to_office",
      status: "draft",
      color: source.color,
      geometry:
        sourceGeometry.length >= 2 ? { type: "LineString", coordinates: sourceGeometry } : null,
      distance_m: source.distance_m,
      geometry_source: source.geometry_source,
      geometry_updated_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !created) fail(locale, "/routes", dbErrorKey(error?.message ?? ""));

  const { error: stopError } = await session.supabase.from("stops").insert(
    reversed.map((stop, index) => ({
      route_id: created.id,
      name: stop.name,
      name_bn: stop.name_bn,
      latitude: stop.latitude,
      longitude: stop.longitude,
      sequence: index + 1,
      offset_min: stop.offset_min,
      dwell_s: stop.dwell_s,
    })),
  );
  if (stopError) fail(locale, `/routes/${created.id}`, dbErrorKey(stopError.message));

  await recalculateRoute(session, created.id);
  revalidateAdmin(["/routes"]);
  redirect(adminPath(locale, `/routes/${created.id}?saved=1`));
}

export async function setRouteStatusAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const routeId = formString(formData, "route_id");
  const status = formString(formData, "status") as RouteStatus;
  if (!isUuid(routeId) || !["draft", "active", "archived"].includes(status)) {
    fail(locale, "/routes", "invalidInput");
  }

  const { error } = await session.supabase.from("routes").update({ status }).eq("id", routeId);
  if (error) fail(locale, `/routes/${routeId}`, dbErrorKey(error.message));
  revalidateAdmin(["/routes", `/routes/${routeId}`]);
  saved(locale, `/routes/${routeId}`);
}

// ── schedules & holidays ─────────────────────────────────────────────────────

export async function saveScheduleAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  const routeId = formString(formData, "route_id");
  const label = formString(formData, "label");
  const departure = formString(formData, "departure_time");
  const days = formList(formData, "days_of_week")
    .map(Number)
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7);

  if (
    !isUuid(routeId) ||
    label.length < 1 ||
    !/^\d{2}:\d{2}/.test(departure) ||
    days.length === 0
  ) {
    fail(locale, "/schedules", "invalidInput");
  }

  const validTo = formOptional(formData, "valid_to");
  const payload = {
    route_id: routeId,
    label,
    days_of_week: [...new Set(days)].sort((a, b) => a - b),
    departure_time: departure,
    default_vehicle_id: formOptional(formData, "default_vehicle_id"),
    default_driver_id: formOptional(formData, "default_driver_id"),
    default_tracker_id: formOptional(formData, "default_tracker_id"),
    valid_from: formString(formData, "valid_from") || new Date().toISOString().slice(0, 10),
    valid_to: validTo,
    is_active: formBoolean(formData, "is_active"),
  };

  if (payload.default_vehicle_id && !isUuid(payload.default_vehicle_id))
    fail(locale, "/schedules", "invalidInput");
  if (payload.default_driver_id && !isUuid(payload.default_driver_id))
    fail(locale, "/schedules", "invalidInput");
  if (payload.default_tracker_id && !isUuid(payload.default_tracker_id))
    fail(locale, "/schedules", "invalidInput");

  const query = isUuid(id)
    ? session.supabase.from("route_schedules").update(payload).eq("id", id)
    : session.supabase.from("route_schedules").insert(payload);
  const { error } = await query;
  if (error) fail(locale, "/schedules", dbErrorKey(error.message));

  revalidateAdmin(["/schedules", "/allocations", "/trips"]);
  saved(locale, "/schedules");
}

export async function toggleScheduleAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const id = formString(formData, "id");
  if (!isUuid(id)) fail(locale, "/schedules", "notFound");

  const { error } = await session.supabase
    .from("route_schedules")
    .update({ is_active: formBoolean(formData, "is_active") })
    .eq("id", id);
  if (error) fail(locale, "/schedules", dbErrorKey(error.message));
  revalidateAdmin(["/schedules", "/allocations"]);
  saved(locale, "/schedules");
}

export async function saveHolidayAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const date = formString(formData, "date");
  const label = formString(formData, "label") || "Holiday";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(locale, "/schedules", "invalidInput");
  const { error } = await session.supabase.from("holidays").upsert({ date, label });
  if (error) fail(locale, "/schedules", dbErrorKey(error.message));
  revalidateAdmin(["/schedules"]);
  saved(locale, "/schedules");
}

export async function deleteHolidayAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const date = formString(formData, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(locale, "/schedules", "invalidInput");
  const { error } = await session.supabase.from("holidays").delete().eq("date", date);
  if (error) fail(locale, "/schedules", dbErrorKey(error.message));
  revalidateAdmin(["/schedules"]);
  saved(locale, "/schedules");
}

export async function backToAdmin(locale: string, path: string): Promise<never> {
  return backTo(locale, path);
}
