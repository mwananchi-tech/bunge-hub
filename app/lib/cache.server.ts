import { redis } from "~/lib/redis.server";

/** Bump to drop every cached entry, e.g. after a query's result shape changes. */
const CACHE_VERSION = 1;

/** TTLs in seconds. odnelazm writes new data in batches, so entries expire
 *  rather than being invalidated; these bound how stale a page can be. */
export const TTL = {
  /** Lists, counts and home-page aggregates: change as new sittings land. */
  list: 10 * 60,
  /** One sitting, member, bill or topic: rarely changes once scraped. */
  detail: 60 * 60,
} as const;

// postgres.js returns Date objects for date/timestamp columns; plain JSON
// would hand them back as strings, so tag them on the way in and revive them
// on the way out.
const DATE_TAG = "__date";

function replacer(this: Record<string, unknown>, key: string, value: unknown) {
  const raw = this[key];
  return raw instanceof Date ? { [DATE_TAG]: raw.toISOString() } : value;
}

function reviver(_key: string, value: unknown) {
  if (value && typeof value === "object" && DATE_TAG in value) {
    return new Date((value as Record<string, string>)[DATE_TAG]);
  }
  return value;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * Read-through cache for a query. `name` identifies the query and `args`
 * its inputs; together they form the key. On a miss, or if Redis is not
 * configured or fails, `load` runs against Postgres as before.
 */
export async function cached<T>(
  name: string,
  args: unknown,
  ttlSeconds: number,
  load: () => Promise<T>
): Promise<T> {
  if (!redis) return load();
  const key = `bh:v${CACHE_VERSION}:${name}:${stableStringify(args ?? null)}`;

  try {
    const hit = await redis.get<string>(key);
    if (hit !== null) return JSON.parse(hit, reviver) as T;
  } catch (err) {
    console.warn(`[cache] get ${name} failed:`, err);
  }

  const value = await load();
  try {
    // Spread arrays so postgres.js RowList metadata (count, columns...) is not stored.
    const plain = Array.isArray(value) ? [...value] : value;
    await redis.set(key, JSON.stringify(plain, replacer), { ex: ttlSeconds });
  } catch (err) {
    console.warn(`[cache] set ${name} failed:`, err);
  }
  return value;
}
