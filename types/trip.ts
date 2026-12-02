import type { Json } from "@/types/database";
import type { PassengerStatus, TripStatus, TripStopStatus } from "@/types/database";

/** `[longitude, latitude]` — GeoJSON order. */
export type LngLat = [number, number];

export type TripCardStop = {
  id: string;
  name: string;
  name_bn: string | null;
  sequence: number;
  latitude: number;
  longitude: number;
  planned_arrival: string;
  actual_arrival: string | null;
  actual_departure: string | null;
  status: TripStopStatus;
};

export type TripLive = {
  latitude: number;
  longitude: number;
  speed_mps: number | null;
  heading_deg: number | null;
  accuracy_m: number | null;
  recorded_at: string;
};

export type TripCard = {
  id: string;
  status: TripStatus;
  trip_date: string;
  planned_start: string;
  started_at: string | null;
  ended_at: string | null;
  cancel_reason: string | null;
  route: {
    id: string;
    code: string;
    name: string;
    name_bn: string | null;
    direction: "to_office" | "from_office";
    color: string;
    geometry: Json | null;
    distance_m: number | null;
    geometry_source: "osrm" | "straight_line" | "manual";
    destination_office_id: string;
  };
  vehicle: {
    id: string;
    registration_number: string;
    label: string;
    type: "bus" | "microbus" | "car";
    capacity: number;
  };
  driver: { full_name: string; phone: string | null };
  stops: TripCardStop[];
  live: TripLive | null;
  role: "passenger" | "driver" | "tracker" | "admin" | "viewer";
  seat_number?: number | null;
  my_stop_id?: string | null;
  passenger_status?: PassengerStatus;
  can_share?: boolean;
  can_manage?: boolean;
  passenger_count?: number;
};

export type TodayPayload = {
  today: string;
  trips: TripCard[];
  tracking: TripCard[];
  notices: Array<{
    id: string;
    type: string;
    title: string;
    body: string | null;
    created_at: string;
    read_at: string | null;
  }>;
};

export type DriverTripsPayload = {
  today: string;
  trips: TripCard[];
};

export type ManifestRow = {
  id: string;
  employee_id: string;
  employee_code: string;
  full_name: string;
  full_name_bn: string | null;
  phone: string | null;
  seat_number: number;
  stop_id: string;
  stop_name: string;
  stop_sequence: number;
  status: PassengerStatus;
  boarded_at: string | null;
};

export type LiveAdminTrip = TripCard & {
  passenger_count: number;
  driver_phone: string | null;
};

/** Extract `[lng, lat]` pairs from the route geometry JSON. */
export function geometryToLngLat(geometry: Json | null | undefined): LngLat[] {
  if (!geometry || typeof geometry !== "object" || Array.isArray(geometry)) return [];
  const raw = (geometry as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(raw)) return [];
  const out: LngLat[] = [];
  for (const point of raw) {
    if (
      Array.isArray(point) &&
      point.length >= 2 &&
      Number.isFinite(Number(point[0])) &&
      Number.isFinite(Number(point[1]))
    ) {
      out.push([Number(point[0]), Number(point[1])]);
    }
  }
  return out;
}

export type GeoJsonLineString = {
  type: "LineString";
  coordinates: LngLat[];
};
