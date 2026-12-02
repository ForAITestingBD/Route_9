/**
 * Public, build-time configuration. Anything secret must live in a server-only module.
 */

export type TrackingTransport = "realtime" | "polling";

function numberFromEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const appConfig = {
  timezone: process.env.APP_TIMEZONE || "Asia/Dhaka",
  mapTileUrl:
    process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  mapAttribution:
    process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || "© OpenStreetMap contributors",
  trackingTransport: (process.env.NEXT_PUBLIC_TRACKING_TRANSPORT ||
    process.env.TRACKING_TRANSPORT ||
    "realtime") as TrackingTransport,
  routingProvider: process.env.ROUTING_PROVIDER || "osrm",
  osrmBaseUrl: process.env.OSRM_BASE_URL || "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  tracking: {
    movingIntervalMs: 8_000,
    stationaryIntervalMs: 25_000,
    minDistanceM: 20,
    minIntervalMs: 15_000,
    accuracyThresholdM: 100,
    batchSize: 100,
    queueLimit: 500,
    breadcrumbSeconds: 30,
  },
  eta: {
    trafficFactor: 1.15,
    offRouteMeters: 150,
    delayThresholdMin: 5,
    observedWindowMin: 5,
    ratioMin: 0.4,
    ratioMax: 2.0,
    smoothingAlpha: 0.3,
    gpsStaleSeconds: 60,
  },
  retention: {
    breadcrumbDays: 30,
  },
  defaultWorkingDays: [6, 7, 1, 2, 3, 4] as number[],
} as const;

/** Settings that can come from `app_settings` (DB) with these fallbacks. */
export type AppSettings = {
  workingDays: number[];
  delayThresholdMin: number;
  trafficFactor: number;
  breadcrumbRetentionDays: number;
  gpsLostAlertMin: number;
  staleTripHours: number;
  movingIntervalMs: number;
  stationaryIntervalMs: number;
  manifestShowPhone: boolean;
};

export const defaultSettings: AppSettings = {
  workingDays: [...appConfig.defaultWorkingDays],
  delayThresholdMin: appConfig.eta.delayThresholdMin,
  trafficFactor: appConfig.eta.trafficFactor,
  breadcrumbRetentionDays: appConfig.retention.breadcrumbDays,
  gpsLostAlertMin: 2,
  staleTripHours: 6,
  movingIntervalMs: appConfig.tracking.movingIntervalMs,
  stationaryIntervalMs: appConfig.tracking.stationaryIntervalMs,
  manifestShowPhone: false,
};

/**
 * Rough monthly Realtime message estimate for the admin usage hint.
 * Does not claim accuracy — Supabase limits must be verified at build/deploy time.
 */
export function estimateMonthlyMessages(input: {
  tripsPerDay: number;
  tripMinutes: number;
  intervalSeconds: number;
  listeners: number;
  daysPerMonth?: number;
}): number {
  const days = input.daysPerMonth ?? 26;
  const updatesPerTrip = Math.ceil((input.tripMinutes * 60) / Math.max(1, input.intervalSeconds));
  return Math.round(days * input.tripsPerDay * updatesPerTrip * Math.max(0, input.listeners));
}
