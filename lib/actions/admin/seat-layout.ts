"use server";

import {
  dbErrorKey,
  fail,
  formString,
  isUuid,
  revalidateAdmin,
  requireAdminAction,
  saved,
} from "@/lib/actions/admin/shared";
import { parseSeatLayout } from "@/lib/validation/seat-layout";

/**
 * Saves the drag-and-drop seat plan for a vehicle. The layout is re-validated against the
 * vehicle's current capacity on the server; the client is never trusted with either.
 */
export async function saveSeatLayoutAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const vehicleId = formString(formData, "vehicle_id");

  if (!isUuid(vehicleId)) fail(locale, "/vehicles", "notFound");

  const { data: vehicle } = await session.supabase
    .from("vehicles")
    .select("id, capacity")
    .eq("id", vehicleId)
    .maybeSingle();

  if (!vehicle) fail(locale, "/vehicles", "notFound");

  let parsed: unknown;
  try {
    parsed = JSON.parse(formString(formData, "seat_layout"));
  } catch {
    fail(locale, `/vehicles/${vehicleId}/seats`, "invalidInput");
  }

  const layout = parseSeatLayout(parsed, vehicle.capacity);
  if (!layout) fail(locale, `/vehicles/${vehicleId}/seats`, "invalidInput");

  const { error } = await session.supabase
    .from("vehicles")
    .update({ seat_layout: layout })
    .eq("id", vehicleId);

  if (error) fail(locale, `/vehicles/${vehicleId}/seats`, dbErrorKey(error.message));

  revalidateAdmin(["/vehicles", `/vehicles/${vehicleId}/seats`, "/allocations", "/trips", "/"]);
  saved(locale, `/vehicles/${vehicleId}/seats`);
}
