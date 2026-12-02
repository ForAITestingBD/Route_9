"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { flushLocationQueue, createLocationQueue, type QueuedPoint } from "@/lib/tracking/queue";
import { shouldSendFix, DEFAULT_FILTER, type GpsFix } from "@/lib/tracking/geo-filter";

type SharingError =
  "gpsDenied" | "gpsUnavailable" | "insecureContext" | "tripNotActive" | "network" | null;

type LastSent = GpsFix & { sentAt: number };

export type VehicleSharingState = {
  sharing: boolean;
  permission: "unknown" | "granted" | "denied" | "unsupported";
  lastFix: GpsFix | null;
  lastSentAt: number | null;
  queued: number;
  online: boolean;
  error: SharingError;
  wakeLockActive: boolean;
};

const queue = createLocationQueue();

/**
 * Sends the vehicle position while `active && enabled`. Points are filtered for accuracy and
 * movement, and buffered in IndexedDB when the network is unavailable. Requires HTTPS.
 */
export function useVehicleSharing({
  tripId,
  active,
  enabled,
  intervals = DEFAULT_FILTER,
}: {
  tripId: string;
  active: boolean;
  enabled: boolean;
  intervals?: typeof DEFAULT_FILTER;
}) {
  const [state, setState] = useState<VehicleSharingState>({
    sharing: false,
    permission: "unknown",
    lastFix: null,
    lastSentAt: null,
    queued: 0,
    // Must match the server render; the real value is synced after mount below.
    online: true,
    error: null,
    wakeLockActive: false,
  });

  const lastSentRef = useRef<LastSent | null>(null);
  const queueRef = useRef(queue);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const enabledRef = useRef(enabled);
  const activeRef = useRef(active);
  const intervalsRef = useRef(intervals);

  useEffect(() => {
    enabledRef.current = enabled;
    activeRef.current = active;
  }, [enabled, active]);

  // Callers may pass an inline object; keep the latest thresholds without restarting the
  // geolocation watch (an object in the effect deps would re-run it on every render).
  useEffect(() => {
    intervalsRef.current = intervals;
  }, [intervals]);

  const refreshQueueSize = useCallback(async () => {
    const size = await queueRef.current.size(tripId);
    setState((prev) => (prev.queued === size ? prev : { ...prev, queued: size }));
  }, [tripId]);

  const flushQueue = useCallback(async () => {
    if (!navigator.onLine) return;
    const size = await queueRef.current.size(tripId);
    if (size === 0) return;

    try {
      await flushLocationQueue({
        queue: queueRef.current,
        tripId,
        batchSize: 50,
        send: async (points: QueuedPoint[]) => {
          const supabase = getBrowserSupabase();
          const { error } = await supabase.rpc("report_location_batch", {
            p_trip_id: tripId,
            p_points: points,
          });
          if (error) throw new Error(error.message);
        },
      });
    } catch {
      // Keep points queued; a later flush will retry.
    }
    await refreshQueueSize();
  }, [tripId, refreshQueueSize]);

  const queuePoint = useCallback(
    async (fix: GpsFix) => {
      const point: QueuedPoint = {
        lat: fix.latitude,
        lng: fix.longitude,
        speed: fix.speed,
        heading: fix.heading,
        accuracy: fix.accuracy,
        recorded_at: new Date(fix.timestamp).toISOString(),
      };
      await queueRef.current.enqueue(tripId, point);
      await refreshQueueSize();
    },
    [tripId, refreshQueueSize],
  );

  const sendFix = useCallback(
    async (fix: GpsFix) => {
      if (!navigator.onLine) {
        await queuePoint(fix);
        return;
      }

      const supabase = getBrowserSupabase();
      const { error } = await supabase.rpc("report_location", {
        p_trip_id: tripId,
        p_lat: fix.latitude,
        p_lng: fix.longitude,
        p_speed: fix.speed,
        p_heading: fix.heading,
        p_accuracy: fix.accuracy,
        p_recorded_at: new Date(fix.timestamp).toISOString(),
      });

      if (error) {
        if (error.message.toLowerCase().includes("not active")) {
          setState((prev) => ({ ...prev, error: "tripNotActive" }));
          return;
        }
        await queuePoint(fix);
        setState((prev) => ({ ...prev, error: "network" }));
        return;
      }

      lastSentRef.current = { ...fix, sentAt: Date.now() };
      setState((prev) => ({
        ...prev,
        lastSentAt: Date.now(),
        error: null,
      }));
      // Opportunistically drain older buffered points after a successful send.
      if (queueRef.current) void flushQueue();
    },
    [tripId, queuePoint, flushQueue],
  );

  useEffect(() => {
    const onOnline = () => {
      setState((prev) => ({ ...prev, online: true }));
      if (activeRef.current && enabledRef.current) void flushQueue();
    };
    const onOffline = () => setState((prev) => ({ ...prev, online: false, error: null }));
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // Initialise from the browser after hydration, not during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((prev) =>
      prev.online === navigator.onLine ? prev : { ...prev, online: navigator.onLine },
    );

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [flushQueue]);

  // This effect intentionally initialises sharing state from browser capabilities and the
  // geolocation watch, which are external systems React cannot read during render.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!active || !enabled) return;

    if (!window.isSecureContext && window.location.hostname !== "localhost") {
      setState((prev) => ({
        ...prev,
        error: "insecureContext",
        permission: "unsupported",
        sharing: false,
      }));
      return;
    }

    if (!("geolocation" in navigator)) {
      setState((prev) => ({
        ...prev,
        error: "gpsUnavailable",
        permission: "unsupported",
        sharing: false,
      }));
      return;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, sharing: true, error: null }));

    void flushQueue();
    const interval = window.setInterval(() => {
      if (activeRef.current && enabledRef.current) void flushQueue();
    }, 30_000);

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (cancelled) return;
        const fix: GpsFix = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          speed:
            Number.isFinite(position.coords.speed) && position.coords.speed !== null
              ? position.coords.speed
              : null,
          heading:
            Number.isFinite(position.coords.heading) && position.coords.heading !== null
              ? position.coords.heading
              : null,
          timestamp: position.timestamp,
        };

        setState((prev) => ({
          ...prev,
          lastFix: fix,
          permission: "granted",
          error: null,
        }));

        const decision = shouldSendFix(fix, lastSentRef.current, Date.now(), intervalsRef.current);
        if (decision.accept) void sendFix(fix);
      },
      (error) => {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          sharing: false,
          permission: error.code === error.PERMISSION_DENIED ? "denied" : prev.permission,
          error: error.code === error.PERMISSION_DENIED ? "gpsDenied" : "gpsUnavailable",
        }));
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5_000,
        timeout: 20_000,
      },
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(interval);
    };
  }, [active, enabled, tripId, sendFix, flushQueue]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Wake lock keeps the screen (and GPS) alive; re-acquire when returning to the tab.
  useEffect(() => {
    let cancelled = false;

    const requestWakeLock = async () => {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
      };
      if (!nav.wakeLock || !active || !enabled || document.visibilityState !== "visible") return;
      try {
        const lock = await nav.wakeLock.request("screen");
        if (cancelled) {
          await lock.release();
          return;
        }
        wakeLockRef.current = lock;
        setState((prev) => ({ ...prev, wakeLockActive: true }));
      } catch {
        setState((prev) => ({ ...prev, wakeLockActive: false }));
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible" && active && enabled) void requestWakeLock();
    };

    if (active && enabled) void requestWakeLock();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (lock) void lock.release().catch(() => undefined);
      setState((prev) => ({ ...prev, wakeLockActive: false }));
    };
  }, [active, enabled]);

  return state;
}
