"use client";

import "leaflet/dist/leaflet.css";

import { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, Polyline, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import { Crosshair, Bus } from "lucide-react";
import { appConfig } from "@/lib/config";
import { boundsOf } from "@/lib/geo";
import type { LngLat } from "@/types/trip";

export type MapStop = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  sequence: number;
  isMine?: boolean;
};

export type MapVehicle = {
  latitude: number;
  longitude: number;
  heading_deg?: number | null;
};

export type FleetVehicle = MapVehicle & {
  id: string;
  label: string;
  sublabel?: string;
};

export type LeafletMapProps = {
  geometry: LngLat[];
  stops?: MapStop[];
  vehicle?: MapVehicle | null;
  vehicles?: FleetVehicle[];
  color?: string;
  height?: number;
  onSelectVehicle?: (id: string) => void;
  ariaLabel?: string;
  recenterLabel?: string;
};

function FitData({
  geometry,
  stops,
  vehicle,
  vehicles,
}: {
  geometry: LngLat[];
  stops: MapStop[];
  vehicle: MapVehicle | null | undefined;
  vehicles: FleetVehicle[] | undefined;
}) {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current) return;
    const points = [
      ...geometry.map(([longitude, latitude]) => ({ latitude, longitude })),
      ...stops.map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude })),
      ...(vehicle ? [{ latitude: vehicle.latitude, longitude: vehicle.longitude }] : []),
      ...(vehicles?.map((item) => ({ latitude: item.latitude, longitude: item.longitude })) ?? []),
    ];
    const bounds = boundsOf(points);
    if (!bounds) return;
    fitted.current = true;
    if (points.length === 1) {
      map.setView(bounds[0], 15);
    } else {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
    }
  }, [geometry, stops, vehicle, vehicles, map]);

  return null;
}

function Recenter({ vehicle, label }: { vehicle: MapVehicle; label: string }) {
  const map = useMap();
  const ref = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    // Keep clicks on the button from starting a map drag or map click.
    if (ref.current) L.DomEvent.disableClickPropagation(ref.current);
  }, []);

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => map.flyTo([vehicle.latitude, vehicle.longitude], Math.max(map.getZoom(), 15))}
      className="absolute bottom-3 right-3 z-[800] inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-md"
      aria-label={label}
    >
      <Crosshair className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

function busIcon(heading: number | null | undefined): L.DivIcon {
  const rotation = Number.isFinite(heading ?? NaN) ? heading : 0;
  return L.divIcon({
    className: "",
    html: `<div class="vehicle-marker" style="transform: rotate(${rotation}deg)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 17V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10"/><path d="M4 11h16"/><path d="M7 17v2"/><path d="M17 17v2"/><circle cx="7.5" cy="14.5" r="1"/><circle cx="16.5" cy="14.5" r="1"/></svg></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function stopIcon(stop: MapStop): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div class="stop-marker${stop.isMine ? " stop-marker-my" : ""}" aria-hidden="true">${stop.sequence}</div>`,
    iconSize: stop.isMine ? [30, 30] : [24, 24],
    iconAnchor: stop.isMine ? [15, 15] : [12, 12],
  });
}

export default function LeafletMap({
  geometry,
  stops = [],
  vehicle,
  vehicles,
  color = "#0f766e",
  height = 320,
  onSelectVehicle,
  ariaLabel = "Map",
  recenterLabel = "Center on bus",
}: LeafletMapProps) {
  const center: [number, number] = useMemo(() => {
    if (vehicle) return [vehicle.latitude, vehicle.longitude];
    if (stops[0]) return [stops[0].latitude, stops[0].longitude];
    if (vehicles?.[0]) return [vehicles[0].latitude, vehicles[0].longitude];
    const first = geometry[0];
    return first ? [first[1], first[0]] : [23.8103, 90.4125];
  }, [vehicle, stops, vehicles, geometry]);

  const line = useMemo(
    () => geometry.map(([longitude, latitude]) => [latitude, longitude] as [number, number]),
    [geometry],
  );

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-border"
      style={{ height }}
      role="region"
      aria-label={ariaLabel}
    >
      <MapContainer
        center={center}
        zoom={13}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer url={appConfig.mapTileUrl} attribution={appConfig.mapAttribution} maxZoom={19} />
        {line.length >= 2 ? (
          <Polyline positions={line} pathOptions={{ color, weight: 5, opacity: 0.8 }} />
        ) : null}

        {stops.map((stop) => (
          <Marker key={stop.id} position={[stop.latitude, stop.longitude]} icon={stopIcon(stop)}>
            <Popup>
              <span className="text-sm font-semibold">
                {stop.sequence}. {stop.name}
              </span>
            </Popup>
          </Marker>
        ))}

        {vehicles?.map((item) => (
          <Marker
            key={item.id}
            position={[item.latitude, item.longitude]}
            icon={busIcon(item.heading_deg)}
            eventHandlers={onSelectVehicle ? { click: () => onSelectVehicle(item.id) } : undefined}
          >
            <Popup>
              <span className="text-sm font-semibold">{item.label}</span>
              {item.sublabel ? <span className="block text-xs">{item.sublabel}</span> : null}
            </Popup>
          </Marker>
        ))}

        {vehicle ? (
          <Marker
            position={[vehicle.latitude, vehicle.longitude]}
            icon={busIcon(vehicle.heading_deg)}
          >
            <Popup>
              <span className="inline-flex items-center gap-1 text-sm font-semibold">
                <Bus className="h-4 w-4" aria-hidden /> Bus
              </span>
            </Popup>
          </Marker>
        ) : null}

        <FitData geometry={geometry} stops={stops} vehicle={vehicle} vehicles={vehicles} />

        {vehicle ? <Recenter vehicle={vehicle} label={recenterLabel} /> : null}
      </MapContainer>
    </div>
  );
}
