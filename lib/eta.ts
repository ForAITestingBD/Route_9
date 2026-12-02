import type { LngLat, TripCardStop } from "@/types/trip";
import {
  lngLatToPoints,
  polylineMetrics,
  snapToPolyline,
  stopDistances,
  type LatLngPoint,
} from "@/lib/geo";

export type EtaConfidence = "high" | "medium" | "low";
export type EtaBasis = "live" | "planned" | "unavailable";

export type EtaFix = {
  latitude: number;
  longitude: number;
  speedMps?: number | null;
  accuracyM?: number | null;
  recordedAt: string;
};

export type EtaStop = Pick<
  TripCardStop,
  "id" | "latitude" | "longitude" | "planned_arrival" | "status" | "sequence"
>;

export type EtaOptions = {
  stops: EtaStop[];
  geometry?: LngLat[] | null;
  fix?: EtaFix | null;
  now?: Date;
  targetStopId?: string | null;
  delayThresholdMin?: number;
  observedRatio?: number | null;
  gpsStaleSeconds?: number;
};

export type EtaResult = {
  targetStopId: string | null;
  nextStopId: string | null;
  remainingMeters: number;
  etaSeconds: number | null;
  estimatedArrival: Date | null;
  plannedArrival: Date | null;
  delayMinutes: number | null;
  confidence: EtaConfidence;
  basis: EtaBasis;
  offRouteM: number | null;
  gpsAgeSeconds: number | null;
  speedRatio: number;
};

const MIN_RATIO = 0.4;
const MAX_RATIO = 2;
const SMOOTHING = 0.3;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function validDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Live ETA using the trip's planned per-leg times plus an observed-speed correction.
 * It deliberately never divides the whole remaining distance by one global speed:
 * every leg keeps its own planned duration, and only the current leg's pace is adjusted.
 */
export function estimateEta(options: EtaOptions): EtaResult {
  const now = options.now ?? new Date();
  const staleSeconds = options.gpsStaleSeconds ?? 60;
  const sorted = [...options.stops].sort((a, b) => a.sequence - b.sequence);

  const empty: EtaResult = {
    targetStopId: null,
    nextStopId: null,
    remainingMeters: 0,
    etaSeconds: null,
    estimatedArrival: null,
    plannedArrival: null,
    delayMinutes: null,
    confidence: "low",
    basis: "unavailable",
    offRouteM: null,
    gpsAgeSeconds: null,
    speedRatio: 1,
  };

  if (sorted.length === 0) return empty;

  const stopPoints: LatLngPoint[] = sorted.map((stop) => ({
    latitude: stop.latitude,
    longitude: stop.longitude,
  }));

  const geometryPoints = options.geometry && options.geometry.length >= 2
    ? lngLatToPoints(options.geometry)
    : stopPoints;

  const metrics = polylineMetrics(geometryPoints);
  const along = stopDistances(stopPoints, geometryPoints);

  const explicitTarget = options.targetStopId
    ? sorted.findIndex((stop) => stop.id === options.targetStopId)
    : -1;

  const fix = options.fix;
  const fixDate = validDate(fix?.recordedAt ?? null);
  const gpsAgeSeconds = fixDate ? Math.max(0, (now.getTime() - fixDate.getTime()) / 1000) : null;
  const stale = gpsAgeSeconds !== null && gpsAgeSeconds > staleSeconds;

  const snap = fix
    ? snapToPolyline(
        { latitude: fix.latitude, longitude: fix.longitude },
        geometryPoints,
        metrics,
      )
    : null;
  const currentAlong = snap?.alongM ?? 0;
  const offRouteM = snap?.offRouteM ?? null;

  // Prefer the next stop ahead of the vehicle, so a stop just passed is not the target.
  const aheadIndex = snap
    ? sorted.findIndex(
        (stop, index) =>
          stop.status !== "departed" &&
          stop.status !== "skipped" &&
          along[index] > currentAlong + 15,
      )
    : -1;
  const pendingIndex = sorted.findIndex(
    (stop) => stop.status !== "departed" && stop.status !== "skipped",
  );

  const targetIndex =
    explicitTarget >= 0
      ? explicitTarget
      : aheadIndex >= 0
        ? aheadIndex
        : pendingIndex >= 0
          ? pendingIndex
          : sorted.length - 1;
  const target = sorted[targetIndex];
  const targetAlong = along[targetIndex];
  const plannedArrival = validDate(target.planned_arrival);

  const nextIndex =
    snap && aheadIndex >= 0
      ? aheadIndex
      : pendingIndex >= 0
        ? pendingIndex
        : targetIndex;
  const nextStopId = sorted[nextIndex]?.id ?? target.id;

  // No usable fix: give the schedule-based estimate, clearly marked as planned.
  if (!fix || !fixDate) {
    const plannedSeconds = plannedArrival
      ? Math.max(0, (plannedArrival.getTime() - now.getTime()) / 1000)
      : null;
    return {
      ...empty,
      targetStopId: target.id,
      nextStopId,
      remainingMeters: Math.max(0, targetAlong),
      etaSeconds: plannedSeconds,
      estimatedArrival: plannedArrival,
      plannedArrival,
      delayMinutes: 0,
      confidence: "low",
      basis: plannedSeconds === null ? "unavailable" : "planned",
      speedRatio: 1,
    };
  }

  const remainingMeters = Math.max(0, targetAlong - currentAlong);

  if (remainingMeters <= 15) {
    const arrival = now;
    const delayMinutes = plannedArrival
      ? Math.round(((arrival.getTime() - plannedArrival.getTime()) / 60_000) * 10) / 10
      : null;
    return {
      targetStopId: target.id,
      nextStopId,
      remainingMeters,
      etaSeconds: 0,
      estimatedArrival: arrival,
      plannedArrival,
      delayMinutes,
      confidence: gpsAgeSeconds !== null && gpsAgeSeconds <= staleSeconds ? "high" : "low",
      basis: stale ? "planned" : "live",
      offRouteM,
      gpsAgeSeconds,
      speedRatio: 1,
    };
  }

  // Locate the stop pair that brackets the vehicle.
  let segment = 0;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (currentAlong >= along[i]) segment = i;
    if (currentAlong < along[i + 1]) break;
  }
  if (segment >= targetIndex) segment = Math.max(0, targetIndex - 1);

  const plannedTime = (index: number): number | null => {
    const date = validDate(sorted[index]?.planned_arrival);
    return date ? date.getTime() : null;
  };

  const segmentStart = along[segment];
  const segmentEnd = along[segment + 1] ?? along[segment] ?? targetAlong;
  const segmentLength = Math.max(1, segmentEnd - segmentStart);
  const fraction = clamp((currentAlong - segmentStart) / segmentLength, 0, 1);

  let plannedSeconds = 0;
  let plannedSources = 0;

  // Current leg: interpolate within the planned time between its two stops.
  const legStart = plannedTime(segment);
  const legEnd = plannedTime(segment + 1);
  if (legStart !== null && legEnd !== null) {
    plannedSeconds += Math.max(0, (legEnd - legStart) / 1000) * (1 - fraction);
    plannedSources += 1;
  }

  // Following full legs up to the target.
  for (let index = Math.max(segment + 1, 0); index < targetIndex; index += 1) {
    const from = plannedTime(index);
    const to = plannedTime(index + 1);
    if (from !== null && to !== null && to > from) {
      plannedSeconds += (to - from) / 1000;
      plannedSources += 1;
    }
  }

  let ratio = 1;
  const observed = fix.speedMps;
  if (observed !== null && observed !== undefined && Number.isFinite(observed)) {
    // Planned pace for the current leg, metres per second.
    const legSeconds =
      legStart !== null && legEnd !== null ? (legEnd - legStart) / 1000 : segmentLength / 8;
    const baseline = segmentLength / Math.max(10, legSeconds);
    const raw = clamp(observed / Math.max(0.5, baseline), MIN_RATIO, MAX_RATIO);
    ratio = clamp(raw * SMOOTHING + (options.observedRatio ?? raw) * (1 - SMOOTHING), MIN_RATIO, MAX_RATIO);
  } else if (options.observedRatio) {
    ratio = clamp(options.observedRatio, MIN_RATIO, MAX_RATIO);
  }

  const projectedRatio = stale ? Math.max(ratio, 1) : ratio;

  const etaSeconds = plannedSeconds > 0 ? Math.round(plannedSeconds / projectedRatio) : null;
  const estimatedArrival =
    etaSeconds === null ? null : new Date(now.getTime() + etaSeconds * 1000);

  const accuracy = fix.accuracyM ?? null;
  const confidence: EtaConfidence =
    !stale &&
    (accuracy === null || accuracy <= 50) &&
    (offRouteM === null || offRouteM <= 100) &&
    ratio >= 0.6 &&
    ratio <= 1.6
      ? "high"
      : gpsAgeSeconds !== null &&
          gpsAgeSeconds <= 120 &&
          (accuracy === null || accuracy <= 200) &&
          (offRouteM === null || offRouteM <= 250)
        ? "medium"
        : "low";

  const delayMinutes =
    estimatedArrival && plannedArrival
      ? Math.round(((estimatedArrival.getTime() - plannedArrival.getTime()) / 60_000) * 10) / 10
      : null;

  if (plannedSources === 0) {
    return {
      ...empty,
      targetStopId: target.id,
      nextStopId,
      remainingMeters,
      confidence: "low",
      basis: "unavailable",
      offRouteM,
      gpsAgeSeconds,
    };
  }

  return {
    targetStopId: target.id,
    nextStopId,
    remainingMeters,
    etaSeconds,
    estimatedArrival,
    plannedArrival,
    delayMinutes,
    confidence,
    basis: stale ? "planned" : "live",
    offRouteM,
    gpsAgeSeconds,
    speedRatio: ratio,
  };
}

export function isDelayed(delayMinutes: number | null, thresholdMin = 5): boolean {
  return delayMinutes !== null && delayMinutes >= thresholdMin;
}

export function formatDuration(seconds: number | null, locale = "en"): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const minutes = seconds < 60 ? 0 : Math.max(0, Math.round(seconds / 60));
  if (locale === "bn") {
    if (minutes < 1) return "এখনই";
    if (minutes < 60) return `${minutes} মিনিট`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `${hours} ঘণ্টা ${rest} মিনিট` : `${hours} ঘণ্টা`;
  }
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}
