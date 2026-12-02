import { describe, expect, it } from "vitest";
import { nextFixDelayMs, shouldSendFix, type GpsFix } from "@/lib/tracking/geo-filter";

function fix(partial: Partial<GpsFix> = {}): GpsFix {
  return {
    latitude: 23.8,
    longitude: 90.36,
    accuracy: 15,
    speed: 0,
    heading: null,
    timestamp: 1_000_000,
    ...partial,
  };
}

describe("shouldSendFix", () => {
  it("accepts the first fix", () => {
    expect(shouldSendFix(fix(), null).accept).toBe(true);
  });

  it("rejects inaccurate fixes", () => {
    const decision = shouldSendFix(fix({ accuracy: 250 }), null);
    expect(decision.accept).toBe(false);
    if (!decision.accept) expect(decision.reason).toBe("accuracy");
  });

  it("accepts movement after the minimum distance", () => {
    const last = { ...fix(), sentAt: 1_000_000 };
    const decision = shouldSendFix(fix({ latitude: 23.8003, timestamp: 1_003_000 }), last);
    expect(decision.accept).toBe(true);
    if (decision.accept) expect(decision.reason).toBe("moved");
  });

  it("rejects jitter in a short window", () => {
    const last = { ...fix(), sentAt: 1_000_000 };
    const decision = shouldSendFix(fix({ latitude: 23.80001, timestamp: 1_003_000 }), last);
    expect(decision.accept).toBe(false);
    if (!decision.accept) expect(decision.reason).toBe("too-soon");
  });

  it("sends a stationary heartbeat eventually", () => {
    const last = { ...fix(), sentAt: 1_000_000 };
    const decision = shouldSendFix(fix({ timestamp: 1_030_000 }), last);
    expect(decision.accept).toBe(true);
    if (decision.accept) expect(decision.reason).toBe("heartbeat");
  });
});

describe("nextFixDelayMs", () => {
  it("uses the shorter interval while moving", () => {
    expect(nextFixDelayMs(5)).toBe(8_000);
    expect(nextFixDelayMs(0)).toBe(25_000);
    expect(nextFixDelayMs(null)).toBe(25_000);
  });
});
