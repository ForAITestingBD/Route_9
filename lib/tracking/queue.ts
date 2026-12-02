import { createStore, get, set, del } from "idb-keyval";

export type QueuedPoint = {
  lat: number;
  lng: number;
  speed?: number | null;
  heading?: number | null;
  accuracy?: number | null;
  recorded_at: string;
};

export type QueueStore = {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
};

export const indexedDbStore: QueueStore = {
  get: (key) => get(key),
  set: (key, value) => set(key, value),
  delete: (key) => del(key),
};

const KEY_PREFIX = "aristo:location-queue:";

export function memoryStore(): QueueStore & { entries: Map<string, unknown> } {
  const entries = new Map<string, unknown>();
  return {
    entries,
    async get<T>(key: string) {
      return entries.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T) {
      entries.set(key, value);
    },
    async delete(key: string) {
      entries.delete(key);
    },
  };
}

/**
 * Offline queue for driver GPS points. Points for one trip are ordered, capped and only
 * removed after the server accepted them. The server remains the validation authority.
 */
export function createLocationQueue(store: QueueStore = indexedDbStore, limit = 500) {
  const keyFor = (tripId: string) => `${KEY_PREFIX}${tripId}`;

  async function read(tripId: string): Promise<QueuedPoint[]> {
    const value = await store.get<QueuedPoint[]>(keyFor(tripId));
    return Array.isArray(value) ? value : [];
  }

  return {
    async enqueue(tripId: string, point: QueuedPoint): Promise<number> {
      const points = await read(tripId);
      points.push(point);
      const capped = points.length > limit ? points.slice(points.length - limit) : points;
      await store.set(keyFor(tripId), capped);
      return capped.length;
    },

    async size(tripId: string): Promise<number> {
      return (await read(tripId)).length;
    },

    async peek(tripId: string, count = 100): Promise<QueuedPoint[]> {
      return (await read(tripId)).slice(0, count);
    },

    async drop(tripId: string, count: number): Promise<number> {
      const points = await read(tripId);
      const remaining = points.slice(Math.max(0, count));
      if (remaining.length === 0) await store.delete(keyFor(tripId));
      else await store.set(keyFor(tripId), remaining);
      return remaining.length;
    },

    async clear(tripId: string): Promise<void> {
      await store.delete(keyFor(tripId));
    },
  };
}

export type LocationQueue = ReturnType<typeof createLocationQueue>;

/** Flush oldest points first. Stops on the first failure so ordering is preserved. */
export async function flushLocationQueue(options: {
  queue: LocationQueue;
  tripId: string;
  send: (points: QueuedPoint[]) => Promise<void>;
  batchSize?: number;
}): Promise<{ sent: number; remaining: number }> {
  const { queue, tripId, send, batchSize = 50 } = options;
  let sent = 0;
  let remaining = await queue.size(tripId);

  while (remaining > 0) {
    const batch = await queue.peek(tripId, Math.min(batchSize, 100));
    if (batch.length === 0) break;
    await send(batch);
    remaining = await queue.drop(tripId, batch.length);
    sent += batch.length;
  }

  return { sent, remaining };
}
