import "server-only";

import { haversineMeters } from "@/lib/geo";
import type { GeoJsonLineString, LngLat } from "@/types/trip";

export type RoutingLeg = { distanceM: number; durationS: number };

export type RoutingResult = {
  geometry: GeoJsonLineString;
  distanceM: number;
  durationS: number;
  legs: RoutingLeg[];
  source: "osrm" | "straight_line";
};

export type RoutingStop = { latitude: number; longitude: number };

const FALLBACK_SPEED_MPS = 6.9; // ~25 km/h, deliberately conservative for a printed fallback.

function straightLine(stops: RoutingStop[]): RoutingResult {
  const coordinates: LngLat[] = stops.map((stop) => [stop.longitude, stop.latitude]);
  const legs: RoutingLeg[] = [];
  let total = 0;

  for (let i = 1; i < stops.length; i += 1) {
    const distanceM = haversineMeters(stops[i - 1], stops[i]);
    total += distanceM;
    legs.push({ distanceM: Math.round(distanceM), durationS: Math.round(distanceM / FALLBACK_SPEED_MPS) });
  }

  return {
    geometry: { type: "LineString", coordinates },
    distanceM: Math.round(total),
    durationS: Math.round(total / FALLBACK_SPEED_MPS),
    legs,
    source: "straight_line",
  };
}

/**
 * Fetches road geometry from OSRM and falls back to a straight line when the demo server
 * is unreachable or unset. The fallback is labelled in the database and in the UI.
 */
export async function fetchRouteGeometry(stops: RoutingStop[]): Promise<RoutingResult> {
  if (stops.length < 2) return straightLine(stops);

  const provider = process.env.ROUTING_PROVIDER || "osrm";
  const baseUrl = (process.env.OSRM_BASE_URL || "").replace(/\/$/, "");
  if (provider !== "osrm" || !baseUrl) return straightLine(stops);

  const path = stops.map((stop) => `${stop.longitude},${stop.latitude}`).join(";");
  const url = `${baseUrl}/route/v1/driving/${path}?overview=full&geometries=geojson&annotations=distance,duration`;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(8_000),
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return straightLine(stops);

    const payload = (await response.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: unknown };
        legs?: Array<{ distance?: number; duration?: number }>;
      }>;
    };

    const route = payload.routes?.[0];
    const raw = route?.geometry?.coordinates;
    if (payload.code !== "Ok" || !route || !Array.isArray(raw)) return straightLine(stops);

    const coordinates: LngLat[] = [];
    for (const point of raw) {
      if (
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(Number(point[0])) &&
        Number.isFinite(Number(point[1]))
      ) {
        coordinates.push([Number(point[0]), Number(point[1])]);
      }
    }
    if (coordinates.length < 2) return straightLine(stops);

    const rawLegs = route.legs ?? [];
    const legs: RoutingLeg[] =
      rawLegs.length === stops.length - 1
        ? rawLegs.map((leg) => ({
            distanceM: Math.round(Number(leg.distance) || 0),
            durationS: Math.round(Number(leg.duration) || 0),
          }))
        : straightLine(stops).legs;

    return {
      geometry: { type: "LineString", coordinates },
      distanceM: Math.round(Number(route.distance) || 0),
      durationS: Math.round(Number(route.duration) || 0),
      legs,
      source: "osrm",
    };
  } catch {
    return straightLine(stops);
  }
}
