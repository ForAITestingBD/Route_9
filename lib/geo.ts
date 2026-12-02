import type { LngLat } from "@/types/trip";

const EARTH_RADIUS_M = 6_371_008.8;

export type LatLngPoint = { latitude: number; longitude: number };

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in metres. */
export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Equirectangular projection of a point onto a segment. Returns t in [0,1] and distance. */
export function projectPointOnSegment(
  point: LatLngPoint,
  start: LatLngPoint,
  end: LatLngPoint,
): { point: LatLngPoint; t: number; distanceM: number } {
  const latScale = 111_320;
  const lngScale = 111_320 * Math.cos(toRadians(point.latitude));

  const ax = (start.longitude - point.longitude) * lngScale;
  const ay = (start.latitude - point.latitude) * latScale;
  const bx = (end.longitude - point.longitude) * lngScale;
  const by = (end.latitude - point.latitude) * latScale;

  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSq));

  const x = ax + t * dx;
  const y = ay + t * dy;

  return {
    point: {
      latitude: point.latitude + y / latScale,
      longitude: point.longitude + x / lngScale,
    },
    t,
    distanceM: Math.hypot(x, y),
  };
}

export type PolylineMetrics = {
  /** Cumulative distance (metres) at each vertex, same length as points. */
  cumulative: number[];
  totalM: number;
};

export function polylineMetrics(points: LatLngPoint[]): PolylineMetrics {
  const cumulative: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    if (i > 0) total += haversineMeters(points[i - 1], points[i]);
    cumulative.push(total);
  }
  return { cumulative, totalM: total };
}

export type SnapResult = {
  latitude: number;
  longitude: number;
  /** Distance along the line from its start, metres. */
  alongM: number;
  /** Perpendicular distance from the line, metres. */
  offRouteM: number;
  segmentIndex: number;
};

/** Snap a position onto a polyline. Returns null when the line has fewer than 2 points. */
export function snapToPolyline(
  point: LatLngPoint,
  points: LatLngPoint[],
  metrics: PolylineMetrics = polylineMetrics(points),
): SnapResult | null {
  if (points.length < 2) return null;

  let best: SnapResult | null = null;
  for (let i = 0; i < points.length - 1; i += 1) {
    const projected = projectPointOnSegment(point, points[i], points[i + 1]);
    if (!best || projected.distanceM < best.offRouteM) {
      const segmentLength = metrics.cumulative[i + 1] - metrics.cumulative[i];
      best = {
        latitude: projected.point.latitude,
        longitude: projected.point.longitude,
        alongM: metrics.cumulative[i] + projected.t * segmentLength,
        offRouteM: projected.distanceM,
        segmentIndex: i,
      };
    }
  }
  return best;
}

/** Convert GeoJSON `[lng, lat]` pairs into points. */
export function lngLatToPoints(coordinates: LngLat[]): LatLngPoint[] {
  return coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));
}

/** Cumulative along-route distance of each stop, made monotonic. */
export function stopDistances(stops: LatLngPoint[], points: LatLngPoint[]): number[] {
  const metrics = polylineMetrics(points);
  const result: number[] = [];
  let previous = -1;

  for (const stop of stops) {
    const snapped = snapToPolyline(stop, points, metrics);
    let distance = snapped?.alongM ?? null;

    if (distance === null) {
      // No geometry: fall back to stopping-point chainage.
      distance = previous < 0 ? 0 : previous + haversineMeters(stops[result.length - 1], stop);
    }

    distance = Math.max(distance, previous, 0);
    result.push(distance);
    previous = distance;
  }

  return result;
}

export function bearingDegrees(from: LatLngPoint, to: LatLngPoint): number {
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const dLng = toRadians(to.longitude - from.longitude);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/** Bounding box with padding, suitable for `fitBounds`. */
export function boundsOf(points: LatLngPoint[]): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  let minLat = points[0].latitude;
  let maxLat = points[0].latitude;
  let minLng = points[0].longitude;
  let maxLng = points[0].longitude;

  for (const point of points) {
    minLat = Math.min(minLat, point.latitude);
    maxLat = Math.max(maxLat, point.latitude);
    minLng = Math.min(minLng, point.longitude);
    maxLng = Math.max(maxLng, point.longitude);
  }

  return [
    [minLat, minLng],
    [maxLat, maxLng],
  ];
}
