"use server";

import {
  dbErrorKey,
  fail,
  formOptional,
  formString,
  isUuid,
  revalidateAdmin,
  requireAdminAction,
  saved,
} from "@/lib/actions/admin/shared";

// ── trip generation ──────────────────────────────────────────────────────────

export async function generateTripsAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const from = formString(formData, "from_date");
  const to = formString(formData, "to_date");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    fail(locale, "/trips", "invalidInput");
  }
  if (to < from) fail(locale, "/trips", "invalidDateRange");

  const { data, error } = await session.supabase.rpc("generate_trips", {
    p_from: from,
    p_to: to,
  });
  if (error) fail(locale, "/trips", dbErrorKey(error.message));

  revalidateAdmin(["/trips", "/tracking", "/"]);
  saved(locale, "/trips", { count: String(data ?? 0) });
}

// ── lifecycle ────────────────────────────────────────────────────────────────

export async function cancelTripAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const tripId = formString(formData, "trip_id");
  const reason = formString(formData, "reason");
  if (!isUuid(tripId) || reason.length < 3 || reason.length > 300) {
    fail(locale, `/trips/${tripId}`, "invalidInput");
  }

  const { error } = await session.supabase.rpc("cancel_trip", {
    p_trip_id: tripId,
    p_reason: reason,
  });
  if (error) fail(locale, `/trips/${tripId}`, dbErrorKey(error.message));

  revalidateAdmin(["/trips", `/trips/${tripId}`, "/tracking"]);
  saved(locale, `/trips/${tripId}`);
}

export async function reassignTripAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const tripId = formString(formData, "trip_id");
  const vehicleId = formString(formData, "vehicle_id");
  const driverId = formOptional(formData, "driver_id");
  if (!isUuid(tripId) || !isUuid(vehicleId) || (driverId && !isUuid(driverId))) {
    fail(locale, `/trips/${tripId}`, "invalidInput");
  }

  const { error } = await session.supabase.rpc("reassign_trip_vehicle", {
    p_trip_id: tripId,
    p_vehicle_id: vehicleId,
    p_driver_id: driverId ?? undefined,
  });
  if (error) fail(locale, `/trips/${tripId}`, dbErrorKey(error.message));

  revalidateAdmin(["/trips", `/trips/${tripId}`, "/tracking"]);
  saved(locale, `/trips/${tripId}`);
}

// ── trackers ─────────────────────────────────────────────────────────────────

export async function grantTrackerAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const tripId = formString(formData, "trip_id");
  const code = formString(formData, "employee_code").toUpperCase();
  if (!isUuid(tripId) || code.length < 2) fail(locale, `/trips/${tripId}`, "invalidInput");

  const { data: profile } = await session.supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("employee_code", code)
    .maybeSingle();
  if (!profile) fail(locale, `/trips/${tripId}`, "notFound");

  const { error } = await session.supabase.rpc("grant_trip_tracker", {
    p_trip_id: tripId,
    p_profile_id: profile.id,
  });
  if (error) fail(locale, `/trips/${tripId}`, dbErrorKey(error.message));

  revalidateAdmin([`/trips/${tripId}`, "/trips"]);
  saved(locale, `/trips/${tripId}`);
}

export async function revokeTrackerAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const tripId = formString(formData, "trip_id");
  const profileId = formString(formData, "profile_id");
  if (!isUuid(tripId) || !isUuid(profileId)) fail(locale, `/trips/${tripId}`, "invalidInput");

  const { error } = await session.supabase.rpc("revoke_trip_tracker", {
    p_trip_id: tripId,
    p_profile_id: profileId,
  });
  if (error) fail(locale, `/trips/${tripId}`, dbErrorKey(error.message));

  revalidateAdmin([`/trips/${tripId}`, "/trips"]);
  saved(locale, `/trips/${tripId}`);
}

// ── passenger adjustments ────────────────────────────────────────────────────

export async function upsertTripPassengerAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const tripId = formString(formData, "trip_id");
  const employeeId = formString(formData, "employee_id");
  const stopId = formString(formData, "stop_id");
  const seat = Number(formString(formData, "seat_number"));

  if (!isUuid(tripId) || !isUuid(employeeId) || !isUuid(stopId) || !Number.isInteger(seat)) {
    fail(locale, `/trips/${tripId}`, "invalidInput");
  }

  const { error } = await session.supabase.rpc("upsert_trip_passenger", {
    p_trip_id: tripId,
    p_employee_id: employeeId,
    p_stop_id: stopId,
    p_seat_number: seat,
  });
  if (error) fail(locale, `/trips/${tripId}`, dbErrorKey(error.message));

  revalidateAdmin([`/trips/${tripId}`, "/trips"]);
  saved(locale, `/trips/${tripId}`);
}

export async function setPassengerStatusAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const tripId = formString(formData, "trip_id");
  const employeeId = formString(formData, "employee_id");
  const status = formString(formData, "status");
  if (
    !isUuid(tripId) ||
    !isUuid(employeeId) ||
    !["expected", "boarded", "no_show"].includes(status)
  ) {
    fail(locale, `/trips/${tripId}`, "invalidInput");
  }

  const { error } = await session.supabase.rpc("set_trip_passenger_status", {
    p_trip_id: tripId,
    p_employee_id: employeeId,
    p_status: status as "expected" | "boarded" | "no_show",
  });
  if (error) fail(locale, `/trips/${tripId}`, dbErrorKey(error.message));
  revalidateAdmin([`/trips/${tripId}`]);
  saved(locale, `/trips/${tripId}`);
}
