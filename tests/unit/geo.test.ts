import { describe, expect, it } from "vitest";
import { haversineMeters, projectPointOnSegment, snapToPolyline, polylineMetrics } from "@/lib/geo";

describe("haversineMeters", () => {
  it("returns zero for the same point", () => {
    expect(haversineMeters({ latitude: 23.8, longitude: 90.4 }, { latitude: 23.8, longitude: 90.4 })).toBe(0);
  });

  it("measures a known short distance", () => {
    const distance = haversineMeters(
      { latitude: 23.8, longitude: 90.36 },
      { latitude: 23.8, longitude: 90.37 },
    );
    expect(distance).toBeGreaterThan(1000);
    expect(distance).toBeLessThan(1030);
  });
});

describe("projectPointOnSegment", () => {
  it("projects the midpoint to t=0.5", () => {
    const result = projectPointOnSegment(
      { latitude: 23.8, longitude: 90.37 },
      { latitude: 23.8, longitude: 90.36 },
      { latitude: 23.8, longitude: 90.38 },
    );
    expect(result.t).toBeCloseTo(0.5, 2);
    expect(result.distanceM).toBeLessThan(5);
  });
});

describe("snapToPolyline", () => {
  const line = [
    { latitude: 23.8, longitude: 90.36 },
    { latitude: 23.8, longitude: 90.38 },
    { latitude: 23.8, longitude: 90.4 },
  ];

  it("returns distance along the line", () => {
    const metrics = polylineMetrics(line);
    const snap = snapToPolyline({ latitude: 23.8, longitude: 90.37 }, line, metrics);
    expect(snap?.alongM).toBeGreaterThan(950);
    expect(snap?.alongM).toBeLessThan(1050);
  });

  it("measures perpendicular offset", () => {
    const snap = snapToPolyline({ latitude: 23.801, longitude: 90.37 }, line);
    expect(snap?.offRouteM).toBeGreaterThan(100);
    expect(snap?.offRouteM).toBeLessThan(120);
  });

  it("returns null for a single point", () => {
    expect(snapToPolyline({ latitude: 23.8, longitude: 90.37 }, [line[0]])).toBeNull();
  });
});
