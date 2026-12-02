"use server";

import {
  dbErrorKey,
  fail,
  formNumber,
  formString,
  isUuid,
  revalidateAdmin,
  requireAdminAction,
  saved,
} from "@/lib/actions/admin/shared";

export async function assignSeatAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const scheduleId = formString(formData, "schedule_id");
  const employeeId = formString(formData, "employee_id");
  const stopId = formString(formData, "pickup_stop_id");
  const seat = Math.round(formNumber(formData, "seat_number", 0) ?? 0);
  const path = `/allocations?schedule=${scheduleId}`;

  if (!isUuid(scheduleId) || !isUuid(employeeId) || !isUuid(stopId) || seat < 1) {
    fail(locale, "/allocations", "invalidInput");
  }

  const { error } = await session.supabase.rpc("assign_seat", {
    p_schedule_id: scheduleId,
    p_employee_id: employeeId,
    p_pickup_stop_id: stopId,
    p_seat_number: seat,
  });
  if (error) fail(locale, path, dbErrorKey(error.message));

  revalidateAdmin(["/allocations", "/trips"]);
  saved(locale, path);
}

export async function removeAssignmentAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const assignmentId = formString(formData, "assignment_id");
  const scheduleId = formString(formData, "schedule_id");
  const path = `/allocations?schedule=${scheduleId}`;

  if (!isUuid(assignmentId)) fail(locale, "/allocations", "notFound");

  const { error } = await session.supabase.rpc("remove_assignment", {
    p_assignment_id: assignmentId,
  });
  if (error) fail(locale, path, dbErrorKey(error.message));

  revalidateAdmin(["/allocations"]);
  saved(locale, path);
}

export async function setAdminScopesAction(formData: FormData): Promise<void> {
  const locale = formString(formData, "locale");
  const session = await requireAdminAction(locale);
  const profileId = formString(formData, "profile_id");
  const officeIds = formData
    .getAll("office_ids")
    .map((value) => (typeof value === "string" ? value : ""))
    .filter(isUuid);
  if (!isUuid(profileId)) fail(locale, "/employees", "notFound");

  const { error } = await session.supabase.rpc("set_admin_office_scopes", {
    p_profile_id: profileId,
    p_office_ids: officeIds,
  });
  if (error) fail(locale, `/employees/${profileId}`, dbErrorKey(error.message));

  revalidateAdmin(["/employees", `/employees/${profileId}`]);
  saved(locale, `/employees/${profileId}`);
}
