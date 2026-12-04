import { Redis } from "@upstash/redis";

// Upstash Redis over REST, used as a query cache in production only.
// Development and Vercel previews query Postgres directly: previews must not
// write result shapes from unmerged query changes into the production cache.
// Nothing here may throw at import time.
declare global {
  var __redis: Redis | null | undefined;
}

function isProduction() {
  return process.env.VERCEL_ENV
    ? process.env.VERCEL_ENV === "production"
    : process.env.NODE_ENV === "production";
}

function createRedis(): Redis | null {
  if (!isProduction()) return null;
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

export const redis: Redis | null =
  global.__redis !== undefined ? global.__redis : (global.__redis = createRedis());
