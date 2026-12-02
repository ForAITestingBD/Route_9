import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/env";
import { toCsv } from "@/lib/csv";
import { dhakaDateString, formatTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!getSupabaseConfig().configured) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();
  if (!profile?.is_active || !["super_admin", "transport_admin"].includes(profile.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const today = dhakaDateString();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("from") ?? "")
    ? url.searchParams.get("from")!
    : today;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("to") ?? "")
    ? url.searchParams.get("to")!
    : today;
  const routeId = url.searchParams.get("route");

  let query = supabase
    .from("trips")
    .select("*")
    .gte("trip_date", from)
    .lte("trip_date", to)
    .order("trip_date", { ascending: false })
    .order("planned_start", { ascending: false })
    .limit(2000);
  if (routeId) query = query.eq("route_id", routeId);

  const { data: trips, error } = await query;
  if (error) return NextResponse.json({ error: "query_failed" }, { status: 500 });

  const tripIds = (trips ?? []).map((trip) => trip.id);
  const routeIds = [...new Set((trips ?? []).map((trip) => trip.route_id))];
  const vehicleIds = [...new Set((trips ?? []).map((trip) => trip.vehicle_id))];
  const driverIds = [...new Set((trips ?? []).map((trip) => trip.driver_id))];

  const [routes, vehicles, drivers, passengers, stops] = await Promise.all([
    routeIds.length ? supabase.from("routes").select("id, code, name").in("id", routeIds) : Promise.resolve({ data: [] as Array<{ id: string; code: string; name: string }> }),
    vehicleIds.length ? supabase.from("vehicles").select("id, label, registration_number, capacity").in("id", vehicleIds) : Promise.resolve({ data: [] as Array<{ id: string; label: string; registration_number: string; capacity: number }> }),
    driverIds.length ? supabase.from("profiles").select("id, full_name").in("id", driverIds) : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
    tripIds.length ? supabase.from("trip_passengers").select("trip_id, status").in("trip_id", tripIds) : Promise.resolve({ data: [] as Array<{ trip_id: string; status: string }> }),
    tripIds.length
      ? supabase
          .from("trip_stops")
          .select("trip_id, sequence, planned_arrival, actual_arrival")
          .in("trip_id", tripIds)
      : Promise.resolve({ data: [] as Array<{ trip_id: string; sequence: number; planned_arrival: string; actual_arrival: string | null }> }),
  ]);

  const routeMap = new Map((routes.data ?? []).map((row) => [row.id, row]));
  const vehicleMap = new Map((vehicles.data ?? []).map((row) => [row.id, row]));
  const driverMap = new Map((drivers.data ?? []).map((row) => [row.id, row]));
  const passengerCount = new Map<string, number>();
  for (const row of passengers.data ?? []) {
    if (row.status !== "cancelled") {
      passengerCount.set(row.trip_id, (passengerCount.get(row.trip_id) ?? 0) + 1);
    }
  }
  const lastStop = new Map<string, { sequence: number; planned_arrival: string; actual_arrival: string | null }>();
  for (const stop of stops.data ?? []) {
    const current = lastStop.get(stop.trip_id);
    if (!current || stop.sequence > current.sequence) {
      lastStop.set(stop.trip_id, {
        sequence: stop.sequence,
        planned_arrival: stop.planned_arrival,
        actual_arrival: stop.actual_arrival,
      });
    }
  }

  const headers = [
    "trip_id",
    "trip_date",
    "route_code",
    "route_name",
    "planned_start",
    "started_at",
    "ended_at",
    "status",
    "vehicle",
    "registration",
    "driver",
    "passengers",
    "capacity",
    "arrival_status",
  ];

  const rows = (trips ?? []).map((trip) => {
    const route = routeMap.get(trip.route_id);
    const vehicle = vehicleMap.get(trip.vehicle_id);
    const driver = driverMap.get(trip.driver_id);
    const last = lastStop.get(trip.id);
    const delayed =
      last?.actual_arrival && new Date(last.actual_arrival).getTime() > new Date(last.planned_arrival).getTime() + 5 * 60_000;
    return [
      trip.id,
      trip.trip_date,
      route?.code ?? "",
      route?.name ?? "",
      formatTime(trip.planned_start, "en"),
      trip.started_at ? formatTime(trip.started_at, "en") : "",
      trip.ended_at ? formatTime(trip.ended_at, "en") : "",
      trip.status,
      vehicle?.label ?? "",
      vehicle?.registration_number ?? "",
      driver?.full_name ?? "",
      String(passengerCount.get(trip.id) ?? 0),
      String(vehicle?.capacity ?? ""),
      last?.actual_arrival ? (delayed ? "delayed" : "on_time") : "",
    ];
  });

  const csv = toCsv(headers, rows);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="aristo-route-report-${from}-to-${to}.csv"`,
      "cache-control": "no-store",
    },
  });
}
