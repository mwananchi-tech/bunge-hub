import { Redis } from "@upstash/redis";

// Upstash Redis over REST, used as a query cache. The client exists whenever
// its credentials are set, but cache.server.ts uses it only while serving the
// production site (sharedCacheEnabled): development and previews query
// Postgres directly, so previews never write result shapes from unmerged
// query changes into the production cache. Nothing here may throw at import
// time.
function createRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({
    url,
    token,
    // The cache layer serializes values itself (it has to keep Date objects).
    automaticDeserialization: false,
    // A cache must never be slower than the database it fronts: one quick
    // retry, then give up and fall through to Postgres.
    retry: { retries: 1, backoff: () => 50 },
    signal: () => AbortSignal.timeout(1000),
  });
}

let client: Redis | null | undefined;

/** The Redis client, created on first use: a Worker's environment variables
 *  are read when a request arrives, not when the module loads. */
export function getRedis(): Redis | null {
  if (client === undefined) client = createRedis();
  return client;
}
