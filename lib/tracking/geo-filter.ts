import { haversineMeters } from "@/lib/geo";

export type GpsFix = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  timestamp: number;
};

export type FixDecision =
  | { accept: true; reason: "first" | "moved" | "heartbeat" }
  | { accept: false; reason: "accuracy" | "too-soon" | "not-moving" };

export type FilterOptions = {
  minAccuracyM: number;
  movingSpeedMps: number;
  minDistanceM: number;
  movingIntervalMs: number;
  stationaryIntervalMs: number;
};

export const DEFAULT_FILTER: FilterOptions = {
  minAccuracyM: 100,
  movingSpeedMps: 1.5,
  minDistanceM: 20,
  movingIntervalMs: 8_000,
  stationaryIntervalMs: 25_000,
};

/** Decides whether a GPS sample is good enough to send, and when the next heartbeat is due. */
export function shouldSendFix(
  fix: GpsFix,
  lastSent: (GpsFix & { sentAt: number }) | null,
  now = fix.timestamp,
  options: FilterOptions = DEFAULT_FILTER,
): FixDecision {
  if (fix.accuracy !== null && fix.accuracy > options.minAccuracyM) {
    return { accept: false, reason: "accuracy" };
  }

  if (!lastSent) return { accept: true, reason: "first" };

  const elapsed = now - lastSent.sentAt;
  const moved = haversineMeters(
    { latitude: lastSent.latitude, longitude: lastSent.longitude },
    { latitude: fix.latitude, longitude: fix.longitude },
  );

  const moving =
    (fix.speed !== null && fix.speed >= options.movingSpeedMps) || moved >= options.minDistanceM;

  if (!moving) {
    return elapsed >= options.stationaryIntervalMs
      ? { accept: true, reason: "heartbeat" }
      : { accept: false, reason: elapsed < options.movingIntervalMs ? "too-soon" : "not-moving" };
  }

  if (moved < options.minDistanceM && elapsed < options.movingIntervalMs) {
    return { accept: false, reason: "too-soon" };
  }

  return { accept: true, reason: "moved" };
}

/** Adaptive delay for the next GPS sample. */
export function nextFixDelayMs(
  speedMps: number | null,
  options: Pick<FilterOptions, "movingIntervalMs" | "stationaryIntervalMs"> = DEFAULT_FILTER,
): number {
  return speedMps !== null && speedMps >= 1.5
    ? options.movingIntervalMs
    : options.stationaryIntervalMs;
}

export function formatGpsAccuracy(accuracy: number | null): string {
  if (accuracy === null || !Number.isFinite(accuracy)) return "—";
  return `${Math.round(accuracy)} m`;
}
