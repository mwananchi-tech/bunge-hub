import { getRedis } from "~/lib/server/redis.server";
import { sharedCacheEnabled } from "~/lib/server/request-context.server";

/** Bump to drop every cached entry, e.g. after a query's result shape changes. */
const CACHE_VERSION = 4;

/** TTLs in seconds. msingi writes new data in scheduled batches, never in
 *  response to a visitor: news every 3 hours (shown only once the daily
 *  enrichment links it), summaries daily, bill stages and member standings
 *  twice a week, new sittings twice a week and twice a month. Entries expire
 *  rather than being invalidated, so these bound how stale a page can be. */
export const TTL = {
  /** Lists, counts, search and home-page aggregates. */
  list: 60 * 60,
  /** One sitting, member, bill or topic, and what hangs off it. */
  detail: 6 * 60 * 60,
  /** Data that changes twice a week at most, such as committees. */
  stable: 24 * 60 * 60,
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
 * Read-through cache for a query. Only queries that cost the database real
 * time go through it; a quick indexed lookup goes straight to Postgres,
 * where a Redis round trip would cost bandwidth and save nothing.
 *
 * `name` identifies the query and `args` its inputs; together they form the
 * key. On a miss, or if Redis is not
 * configured or fails, `load` runs against Postgres as before. `shouldStore`
 * can keep a loaded value out of Redis, e.g. a large row few visitors read.
 */
export async function cached<T>(
  name: string,
  args: unknown,
  ttlSeconds: number,
  load: () => Promise<T>,
  { shouldStore }: { shouldStore?: (value: T) => boolean } = {}
): Promise<T> {
  const redis = sharedCacheEnabled() ? getRedis() : null;
  if (!redis) return load();
  const key = `bh:v${CACHE_VERSION}:${name}:${stableStringify(args ?? null)}`;

  try {
    const hit = await redis.get<string>(key);
    if (hit !== null) return JSON.parse(hit, reviver) as T;
  } catch (err) {
    console.warn(`[cache] get ${name} failed:`, err);
  }

  const value = await load();
  if (shouldStore && !shouldStore(value)) return value;
  try {
    // Spread arrays so postgres.js RowList metadata (count, columns...) is not stored.
    const plain = Array.isArray(value) ? [...value] : value;
    await redis.set(key, JSON.stringify(plain, replacer), { ex: ttlSeconds });
  } catch (err) {
    console.warn(`[cache] set ${name} failed:`, err);
  }
  return value;
}
