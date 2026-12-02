import { describe, expect, it } from "vitest";
import { estimateEta, formatDuration, isDelayed, type EtaStop } from "@/lib/eta";
import type { LngLat } from "@/types/trip";

const geometry: LngLat[] = [
  [90.36, 23.8],
  [90.38, 23.8],
  [90.4, 23.8],
];

function stop(id: string, sequence: number, lng: number, time: string): EtaStop {
  return {
    id,
    sequence,
    latitude: 23.8,
    longitude: lng,
    planned_arrival: `2026-12-01T${time}:00.000Z`,
    status: "pending",
  };
}

const stops = [
  stop("s1", 1, 90.36, "08:00"),
  stop("s2", 2, 90.38, "08:10"),
  stop("s3", 3, 90.4, "08:20"),
];

describe("estimateEta", () => {
  it("falls back to the planned arrival without a fix", () => {
    const result = estimateEta({
      stops,
      geometry,
      fix: null,
      now: new Date("2026-12-01T07:50:00.000Z"),
    });
    expect(result.basis).toBe("planned");
    expect(result.confidence).toBe("low");
    expect(result.etaSeconds).toBe(600);
    expect(result.targetStopId).toBe("s1");
  });

  it("uses leg durations and observed speed instead of one global constant", () => {
    const result = estimateEta({
      stops,
      geometry,
      fix: {
        latitude: 23.8,
        longitude: 90.37,
        speedMps: 6,
        accuracyM: 15,
        recordedAt: "2026-12-01T08:05:00.000Z",
      },
      now: new Date("2026-12-01T08:05:00.000Z"),
    });

    expect(result.basis).toBe("live");
    expect(result.confidence).toBe("medium");
    expect(result.targetStopId).toBe("s2");
    expect(result.remainingMeters).toBeGreaterThan(950);
    expect(result.remainingMeters).toBeLessThan(1050);
    // The current leg has 300 planned seconds left; a faster pace reduces it.
    expect(result.etaSeconds).toBeGreaterThan(100);
    expect(result.etaSeconds).toBeLessThan(300);
  });

  it("increases ETA when observed speed is slower", () => {
    const fast = estimateEta({
      stops,
      geometry,
      fix: { latitude: 23.8, longitude: 90.37, speedMps: 8, recordedAt: "2026-12-01T08:05:00.000Z" },
      now: new Date("2026-12-01T08:05:00.000Z"),
    });
    const slow = estimateEta({
      stops,
      geometry,
      fix: { latitude: 23.8, longitude: 90.37, speedMps: 1, recordedAt: "2026-12-01T08:05:00.000Z" },
      now: new Date("2026-12-01T08:05:00.000Z"),
    });
    expect(slow.etaSeconds).toBeGreaterThan(fast.etaSeconds ?? 0);
    expect(slow.speedRatio).toBeLessThan(fast.speedRatio);
  });

  it("targets an explicit stop", () => {
    const result = estimateEta({
      stops,
      geometry,
      targetStopId: "s3",
      fix: { latitude: 23.8, longitude: 90.37, speedMps: 5, recordedAt: "2026-12-01T08:05:00.000Z" },
      now: new Date("2026-12-01T08:05:00.000Z"),
    });
    expect(result.targetStopId).toBe("s3");
    expect(result.remainingMeters).toBeGreaterThan(2900);
  });

  it("returns zero when the bus is at the stop", () => {
    const result = estimateEta({
      stops,
      geometry,
      fix: { latitude: 23.8, longitude: 90.36, speedMps: 0, recordedAt: "2026-12-01T08:00:00.000Z" },
      now: new Date("2026-12-01T08:00:05.000Z"),
      targetStopId: "s1",
    });
    expect(result.etaSeconds).toBe(0);
    expect(result.remainingMeters).toBeLessThan(20);
  });

  it("marks stale fixes as planned and low confidence", () => {
    const result = estimateEta({
      stops,
      geometry,
      fix: { latitude: 23.8, longitude: 90.37, speedMps: 5, recordedAt: "2026-12-01T07:00:00.000Z" },
      now: new Date("2026-12-01T08:05:00.000Z"),
    });
    expect(result.basis).toBe("planned");
    expect(result.confidence).toBe("low");
  });

  it("handles an empty stop list", () => {
    const result = estimateEta({ stops: [], geometry, now: new Date() });
    expect(result.etaSeconds).toBeNull();
    expect(result.basis).toBe("unavailable");
  });
});

describe("formatDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatDuration(30)).toBe("now");
    expect(formatDuration(90)).toBe("2 min");
    expect(formatDuration(3_600)).toBe("1 h");
    expect(formatDuration(5_400)).toBe("1 h 30 min");
    expect(formatDuration(null)).toBe("—");
  });
});

describe("isDelayed", () => {
  it("compares against the threshold", () => {
    expect(isDelayed(4, 5)).toBe(false);
    expect(isDelayed(5, 5)).toBe(true);
    expect(isDelayed(null)).toBe(false);
  });
});
