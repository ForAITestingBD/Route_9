/**
 * Dev-only trip simulator.
 *
 * Signs in as a real driver/tracker account and replays the trip's route geometry through the
 * same `report_location` RPC the PWA uses, so RLS, validation and Realtime are exercised for real.
 * It never uses the service-role key.
 *
 *   pnpm simulate --trip <uuid> --employee APL1234 --password '…'
 *
 * Environment fallbacks: SIM_SUPABASE_URL, SIM_SUPABASE_PUBLISHABLE_KEY, SIM_DRIVER_EMPLOYEE_CODE,
 * SIM_DRIVER_PASSWORD, SIM_TRIP_ID, SIM_SPEED_MPS, SIM_INTERVAL_MS, SIM_NOISE_M, SIM_DROPOUT_EVERY,
 * SIM_DROPOUT_SECONDS, EMPLOYEE_LOGIN_EMAIL_DOMAIN.
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { haversineMeters, type LatLngPoint } from "../lib/geo";
import { geometryToLngLat, type TripCard } from "../types/trip";

type Args = Record<string, string>;

function parseArgs(argv: string[]): Args {
  const args: Args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i];
    if (!value.startsWith("--")) continue;
    const key = value.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = "true";
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const supabaseUrl = process.env.SIM_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const publishableKey =
  process.env.SIM_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";
const employeeCode = args.employee || process.env.SIM_DRIVER_EMPLOYEE_CODE || "";
const password = args.password || process.env.SIM_DRIVER_PASSWORD || "";
const tripId = args.trip || process.env.SIM_TRIP_ID || "";
const speedMps = Number(args.speed || process.env.SIM_SPEED_MPS || 8);
const intervalMs = Number(args.interval || process.env.SIM_INTERVAL_MS || 5_000);
const noiseM = Number(args.noise || process.env.SIM_NOISE_M || 4);
const dropoutEvery = Number(process.env.SIM_DROPOUT_EVERY || 0);
const dropoutSeconds = Number(process.env.SIM_DROPOUT_SECONDS || 0);
const emailDomain = process.env.EMPLOYEE_LOGIN_EMAIL_DOMAIN || "";

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

if (!supabaseUrl || !publishableKey) fail("Set SIM_SUPABASE_URL and SIM_SUPABASE_PUBLISHABLE_KEY.");
if (!employeeCode || !password || !tripId) fail("Pass --employee, --password and --trip.");
if (!emailDomain) fail("Set EMPLOYEE_LOGIN_EMAIL_DOMAIN (the domain used to create the account).");
if (!Number.isFinite(speedMps) || speedMps <= 0) fail("SIM_SPEED_MPS must be positive.");
if (!Number.isFinite(intervalMs) || intervalMs < 2_000) fail("SIM_INTERVAL_MS must be >= 2000.");

const email = `${employeeCode.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "")}@${emailDomain
  .trim()
  .toLowerCase()}`;

const supabase = createClient(supabaseUrl, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type PathPoint = LatLngPoint & { alongM: number };

function buildPath(points: LatLngPoint[]): PathPoint[] {
  const path: PathPoint[] = [];
  let along = 0;
  for (let i = 0; i < points.length; i += 1) {
    if (i > 0) along += haversineMeters(points[i - 1], points[i]);
    path.push({ ...points[i], alongM: along });
  }
  return path;
}

function pointAt(path: PathPoint[], distanceM: number): PathPoint {
  if (path.length === 0) return { latitude: 0, longitude: 0, alongM: 0 };
  if (distanceM <= 0) return path[0];
  const total = path[path.length - 1].alongM;
  if (distanceM >= total) return path[path.length - 1];

  for (let i = 1; i < path.length; i += 1) {
    if (path[i].alongM < distanceM) continue;
    const start = path[i - 1];
    const end = path[i];
    const segment = Math.max(1, end.alongM - start.alongM);
    const t = (distanceM - start.alongM) / segment;
    return {
      latitude: start.latitude + (end.latitude - start.latitude) * t,
      longitude: start.longitude + (end.longitude - start.longitude) * t,
      alongM: distanceM,
    };
  }
  return path[path.length - 1];
}

function bearing(from: LatLngPoint, to: LatLngPoint): number {
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const dLng = ((to.longitude - from.longitude) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function jitter(meters: number): number {
  if (meters <= 0) return 0;
  return ((Math.random() * 2 - 1) * meters) / 111_320;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let stopped = false;
process.on("SIGINT", () => {
  stopped = true;
  console.log("\n⏹ stopping simulator…");
});

async function main() {
  console.log(`→ signing in as ${employeeCode} (${email})`);
  const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
  if (authError) fail(`login failed: ${authError.message}`);

  const { data: tripData, error: tripError } = await supabase.rpc("get_my_trip", {
    p_trip_id: tripId,
  });
  if (tripError || !tripData) fail(`trip not readable: ${tripError?.message ?? "no data"}`);
  const trip = tripData as unknown as TripCard;
  if (trip.role !== "driver" && trip.role !== "tracker" && trip.role !== "admin") {
    fail(`this account cannot share location for the trip (role: ${trip.role}).`);
  }

  const routePoints = geometryToLngLat(trip.route.geometry).map(([longitude, latitude]) => ({
    latitude,
    longitude,
  }));
  const stopPoints = trip.stops.map((stop) => ({
    latitude: stop.latitude,
    longitude: stop.longitude,
  }));
  const path = buildPath(routePoints.length >= 2 ? routePoints : stopPoints);
  if (path.length < 2) fail("trip route has no usable geometry or stops.");
  const total = path[path.length - 1].alongM;

  console.log(`✓ trip ${trip.route.code} ${trip.route.name} (${Math.round(total)} m, ${trip.status})`);

  let distance = Number(args.start || 0) % Math.max(1, total);
  let sends = 0;
  let nextStatusCheck = Date.now();

  while (!stopped) {
    if (Date.now() >= nextStatusCheck) {
      const { data: latest } = await supabase.rpc("get_my_trip", { p_trip_id: tripId });
      const status = (latest as unknown as TripCard | null)?.status;
      if (status === "completed" || status === "cancelled") {
        console.log(`✓ trip ${status}; simulator exiting.`);
        return;
      }
      if (status === "paused") {
        console.log("⏸ trip paused; waiting…");
        await sleep(intervalMs);
        nextStatusCheck = Date.now() + 30_000;
        continue;
      }
      if (status === "scheduled") {
        console.log("… trip not started yet; waiting (start it from the driver app/admin).");
        await sleep(intervalMs);
        nextStatusCheck = Date.now() + 15_000;
        continue;
      }
      nextStatusCheck = Date.now() + 30_000;
    }

    sends += 1;
    if (dropoutEvery > 0 && sends % dropoutEvery === 0 && dropoutSeconds > 0) {
      console.log(`… simulated GPS dropout for ${dropoutSeconds}s`);
      await sleep(dropoutSeconds * 1_000);
      if (stopped) break;
    }

    const point = pointAt(path, distance);
    const ahead = pointAt(path, Math.min(total, distance + 25));
    const heading = bearing(point, ahead);
    const { error } = await supabase.rpc("report_location", {
      p_trip_id: tripId,
      p_lat: point.latitude + jitter(noiseM),
      p_lng: point.longitude + jitter(noiseM),
      p_speed: speedMps,
      p_heading: heading,
      p_accuracy: Math.max(4, noiseM),
      p_recorded_at: new Date().toISOString(),
    });

    if (error) {
      console.error(`✖ report_location: ${error.message}`);
      if (error.message.toLowerCase().includes("not active")) {
        console.log("trip is no longer active; exiting.");
        return;
      }
    } else {
      const percent = total > 0 ? Math.min(100, Math.round((distance / total) * 100)) : 0;
      console.log(
        `↗ ${percent}% · ${distance.toFixed(0)}/${total.toFixed(0)} m · ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`,
      );
    }

    distance = Math.min(total, distance + (speedMps * intervalMs) / 1000 + 5);
    if (distance >= total) distance = 0; // loop the route until the trip ends
    await sleep(intervalMs);
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
