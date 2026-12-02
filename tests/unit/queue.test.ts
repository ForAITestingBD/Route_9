import { describe, expect, it, vi } from "vitest";
import { createLocationQueue, flushLocationQueue, memoryStore } from "@/lib/tracking/queue";

function point(lat: number) {
  return { lat, lng: 90.36, speed: 5, recorded_at: new Date().toISOString() };
}

describe("location queue", () => {
  it("keeps points in order", async () => {
    const queue = createLocationQueue(memoryStore(), 10);
    await queue.enqueue("t1", point(1));
    await queue.enqueue("t1", point(2));
    const peeked = await queue.peek("t1");
    expect(peeked.map((item) => item.lat)).toEqual([1, 2]);
  });

  it("caps the queue, discarding the oldest points", async () => {
    const queue = createLocationQueue(memoryStore(), 3);
    for (let i = 1; i <= 5; i += 1) await queue.enqueue("t1", point(i));
    expect(await queue.size("t1")).toBe(3);
    expect((await queue.peek("t1")).map((item) => item.lat)).toEqual([3, 4, 5]);
  });

  it("keeps trips separate", async () => {
    const queue = createLocationQueue(memoryStore(), 10);
    await queue.enqueue("t1", point(1));
    await queue.enqueue("t2", point(2));
    expect(await queue.size("t1")).toBe(1);
    expect(await queue.size("t2")).toBe(1);
  });

  it("clears a trip queue", async () => {
    const queue = createLocationQueue(memoryStore(), 10);
    await queue.enqueue("t1", point(1));
    await queue.clear("t1");
    expect(await queue.size("t1")).toBe(0);
  });

  it("flushes in batches and removes only accepted points", async () => {
    const queue = createLocationQueue(memoryStore(), 10);
    for (let i = 1; i <= 5; i += 1) await queue.enqueue("t1", point(i));
    const send = vi.fn(async () => undefined);
    const result = await flushLocationQueue({ queue, tripId: "t1", send, batchSize: 2 });
    expect(result.sent).toBe(5);
    expect(result.remaining).toBe(0);
    expect(send).toHaveBeenCalledTimes(3);
    expect(await queue.size("t1")).toBe(0);
  });

  it("stops flushing on failure and keeps the unsent points", async () => {
    const queue = createLocationQueue(memoryStore(), 10);
    for (let i = 1; i <= 4; i += 1) await queue.enqueue("t1", point(i));
    const send = vi.fn(async () => {
      throw new Error("offline");
    });
    await expect(flushLocationQueue({ queue, tripId: "t1", send, batchSize: 2 })).rejects.toThrow(
      "offline",
    );
    expect(await queue.size("t1")).toBe(4);
  });
});
