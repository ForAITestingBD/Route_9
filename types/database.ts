/**
 * Hand-written mirror of `supabase/migrations`.
 * Regenerate with `pnpm db:types` once a project is linked. Keep in sync when adding columns.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Required extends keyof Row = never> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type AppRole = "super_admin" | "transport_admin" | "driver" | "employee";
export type OfficeType = "head_office" | "branch" | "factory" | "depot" | "other";
export type VehicleType = "bus" | "microbus" | "car";
export type RouteDirection = "to_office" | "from_office";
export type RouteStatus = "draft" | "active" | "archived";
export type AssignmentStatus = "active" | "suspended" | "ended";
export type TripStatus = "scheduled" | "in_progress" | "paused" | "completed" | "cancelled";
export type TripStopStatus = "pending" | "arrived" | "departed" | "skipped";
export type PassengerStatus = "expected" | "boarded" | "no_show" | "cancelled";

export type OfficeRow = {
  id: string;
  code: string;
  name: string;
  name_bn: string | null;
  type: OfficeType;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  geofence_radius_m: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  employee_code: string;
  full_name: string;
  full_name_bn: string | null;
  phone: string | null;
  role: AppRole;
  home_office_id: string | null;
  department: string | null;
  designation: string | null;
  preferred_language: "en" | "bn";
  is_active: boolean;
  must_change_password: boolean;
  consent_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

export type VehicleRow = {
  id: string;
  registration_number: string;
  label: string;
  type: VehicleType;
  capacity: number;
  seat_layout: Json;
  blocked_seats: number[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type DriverRow = {
  profile_id: string;
  license_number: string | null;
  license_expiry: string | null;
  emergency_contact: string | null;
  created_at: string;
  updated_at: string;
};

export type RouteRow = {
  id: string;
  code: string;
  name: string;
  name_bn: string | null;
  destination_office_id: string;
  direction: RouteDirection;
  status: RouteStatus;
  geometry: Json | null;
  distance_m: number | null;
  color: string;
  geometry_source: "osrm" | "straight_line" | "manual";
  geometry_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StopRow = {
  id: string;
  route_id: string;
  name: string;
  name_bn: string | null;
  latitude: number;
  longitude: number;
  sequence: number;
  offset_min: number;
  dwell_s: number;
  leg_distance_m: number | null;
  leg_duration_s: number | null;
  created_at: string;
  updated_at: string;
};

export type RouteScheduleRow = {
  id: string;
  route_id: string;
  label: string;
  days_of_week: number[];
  departure_time: string;
  default_vehicle_id: string | null;
  default_driver_id: string | null;
  default_tracker_id: string | null;
  valid_from: string;
  valid_to: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type RouteAssignmentRow = {
  id: string;
  employee_id: string;
  schedule_id: string;
  pickup_stop_id: string;
  seat_number: number;
  status: AssignmentStatus;
  effective_from: string;
  effective_to: string | null;
  created_at: string;
  updated_at: string;
};

export type HolidayRow = {
  date: string;
  label: string;
  created_at: string;
};

export type TripRow = {
  id: string;
  schedule_id: string | null;
  route_id: string;
  trip_date: string;
  vehicle_id: string;
  driver_id: string;
  status: TripStatus;
  planned_start: string;
  started_at: string | null;
  ended_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type TripStopRow = {
  id: string;
  trip_id: string;
  stop_id: string;
  sequence: number;
  planned_arrival: string;
  actual_arrival: string | null;
  actual_departure: string | null;
  status: TripStopStatus;
};

export type TripPassengerRow = {
  id: string;
  trip_id: string;
  employee_id: string;
  stop_id: string;
  seat_number: number;
  status: PassengerStatus;
  boarded_at: string | null;
  created_at: string;
};

export type TripTrackerRow = {
  id: string;
  trip_id: string;
  profile_id: string;
  granted_by: string | null;
  granted_at: string;
  revoked_at: string | null;
};

export type TripLiveStateRow = {
  trip_id: string;
  latitude: number;
  longitude: number;
  speed_mps: number | null;
  heading_deg: number | null;
  accuracy_m: number | null;
  recorded_at: string;
  reported_by: string | null;
  last_breadcrumb_at: string | null;
  updated_at: string;
};

export type TripLocationHistoryRow = {
  id: number;
  trip_id: string;
  latitude: number;
  longitude: number;
  speed_mps: number | null;
  recorded_at: string;
  created_at: string;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  data: Json;
  read_at: string | null;
  created_at: string;
};

export type AuditLogRow = {
  id: number;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before: Json | null;
  after: Json | null;
  created_at: string;
};

export type AppSettingRow = {
  key: string;
  value: Json;
  updated_at: string;
  updated_by: string | null;
};

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      offices: Table<OfficeRow, "code" | "name">;
      profiles: Table<ProfileRow, "id" | "employee_code" | "full_name">;
      admin_office_scopes: Table<
        { profile_id: string; office_id: string; created_at: string },
        "profile_id" | "office_id"
      >;
      vehicles: Table<VehicleRow, "registration_number" | "label" | "capacity">;
      drivers: Table<DriverRow, "profile_id">;
      routes: Table<RouteRow, "code" | "name" | "destination_office_id">;
      stops: Table<StopRow, "route_id" | "name" | "latitude" | "longitude" | "sequence">;
      route_schedules: Table<
        RouteScheduleRow,
        "route_id" | "label" | "days_of_week" | "departure_time"
      >;
      route_assignments: Table<
        RouteAssignmentRow,
        "employee_id" | "schedule_id" | "pickup_stop_id" | "seat_number"
      >;
      holidays: Table<HolidayRow, "date" | "label">;
      trips: Table<
        TripRow,
        "route_id" | "trip_date" | "vehicle_id" | "driver_id" | "planned_start"
      >;
      trip_stops: Table<TripStopRow, "trip_id" | "stop_id" | "sequence" | "planned_arrival">;
      trip_passengers: Table<
        TripPassengerRow,
        "trip_id" | "employee_id" | "stop_id" | "seat_number"
      >;
      trip_trackers: Table<TripTrackerRow, "trip_id" | "profile_id">;
      trip_live_state: Table<TripLiveStateRow, "trip_id" | "latitude" | "longitude">;
      trip_location_history: Table<
        TripLocationHistoryRow,
        "trip_id" | "latitude" | "longitude" | "recorded_at"
      >;
      notifications: Table<NotificationRow, "user_id" | "type" | "title">;
      audit_logs: Table<AuditLogRow, "action" | "entity_type">;
      app_settings: Table<AppSettingRow, "key" | "value">;
      push_subscriptions: Table<PushSubscriptionRow, "user_id" | "endpoint" | "p256dh" | "auth">;
    };
    Views: Record<string, never>;
    Functions: {
      can_view_trip: { Args: { p_trip_id: string }; Returns: boolean };
      can_view_trip_live: { Args: { p_trip_id: string }; Returns: boolean };
      can_receive_trip_topic: { Args: { p_topic: string }; Returns: boolean };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_super_admin: { Args: Record<string, never>; Returns: boolean };
      current_role_name: { Args: Record<string, never>; Returns: AppRole | null };
      report_location: {
        Args: {
          p_trip_id: string;
          p_lat: number;
          p_lng: number;
          p_speed?: number | null;
          p_heading?: number | null;
          p_accuracy?: number | null;
          p_recorded_at?: string | null;
        };
        Returns: undefined;
      };
      report_location_batch: {
        Args: { p_trip_id: string; p_points: Json };
        Returns: undefined;
      };
      start_trip: { Args: { p_trip_id: string }; Returns: undefined };
      pause_trip: { Args: { p_trip_id: string }; Returns: undefined };
      resume_trip: { Args: { p_trip_id: string }; Returns: undefined };
      end_trip: { Args: { p_trip_id: string }; Returns: undefined };
      cancel_trip: { Args: { p_trip_id: string; p_reason: string }; Returns: undefined };
      set_trip_stop_status: {
        Args: { p_trip_id: string; p_stop_id: string; p_status: TripStopStatus };
        Returns: undefined;
      };
      set_trip_passenger_status: {
        Args: { p_trip_id: string; p_employee_id: string; p_status: PassengerStatus };
        Returns: undefined;
      };
      generate_trips: {
        Args: { p_from?: string; p_to?: string };
        Returns: number;
      };
      grant_trip_tracker: {
        Args: { p_trip_id: string; p_profile_id: string };
        Returns: undefined;
      };
      revoke_trip_tracker: {
        Args: { p_trip_id: string; p_profile_id: string };
        Returns: undefined;
      };
      reassign_trip_vehicle: {
        Args: { p_trip_id: string; p_vehicle_id: string; p_driver_id?: string | null };
        Returns: undefined;
      };
      upsert_trip_passenger: {
        Args: {
          p_trip_id: string;
          p_employee_id: string;
          p_stop_id: string;
          p_seat_number: number;
        };
        Returns: undefined;
      };
      purge_old_locations: { Args: Record<string, never>; Returns: number };
      close_stale_trips: { Args: Record<string, never>; Returns: number };
      mark_password_changed: { Args: Record<string, never>; Returns: undefined };
      give_consent: { Args: Record<string, never>; Returns: undefined };
      admin_require_password_change: { Args: { p_profile_id: string }; Returns: undefined };
      get_my_today: { Args: Record<string, never>; Returns: Json };
      get_my_trip: { Args: { p_trip_id: string }; Returns: Json };
      get_my_driver_trips: { Args: Record<string, never>; Returns: Json };
      get_trip_manifest: { Args: { p_trip_id: string }; Returns: Json };
      get_admin_live_trips: { Args: Record<string, never>; Returns: Json };
      assign_seat: {
        Args: {
          p_schedule_id: string;
          p_employee_id: string;
          p_pickup_stop_id: string;
          p_seat_number: number;
        };
        Returns: undefined;
      };
      remove_assignment: { Args: { p_assignment_id: string }; Returns: undefined };
      set_admin_office_scopes: {
        Args: { p_profile_id: string; p_office_ids: string[] };
        Returns: undefined;
      };
      admin_update_employee: {
        Args: {
          p_profile_id: string;
          p_full_name: string;
          p_full_name_bn?: string | null;
          p_phone?: string | null;
          p_department?: string | null;
          p_designation?: string | null;
          p_home_office_id?: string | null;
        };
        Returns: undefined;
      };
      admin_set_employee_role: {
        Args: { p_profile_id: string; p_role: AppRole };
        Returns: undefined;
      };
      admin_set_employee_active: {
        Args: { p_profile_id: string; p_active: boolean };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: AppRole;
      office_type: OfficeType;
      vehicle_type: VehicleType;
      route_direction: RouteDirection;
      route_status: RouteStatus;
      assignment_status: AssignmentStatus;
      trip_status: TripStatus;
      trip_stop_status: TripStopStatus;
      passenger_status: PassengerStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
