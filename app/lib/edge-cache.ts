/**
 * How long Cloudflare's edge may serve a page without running the Worker.
 *
 * Every page renders the same for every visitor (the theme lives in
 * localStorage), so a successful GET can be shared: repeat requests, from
 * people or crawlers, then never reach the Worker's render, Redis or Postgres.
 * The app marks a response with EDGE_TTL_HEADER (seconds); `workers/app.ts`
 * stores it in the edge cache for that long and strips the header, and
 * browsers always revalidate.
 *
 * msingi writes in scheduled batches, a few times a day at most (see TTL in
 * server/cache.server.ts), so pages can be held for a while.
 */
export const EDGE_TTL_HEADER = "X-Edge-Cache-TTL";

export const EDGE_TTL = {
  /** Home, lists, search and the map. */
  list: 30 * 60,
  /** One sitting, member, bill or topic. */
  detail: 6 * 60 * 60,
  /** The sitemap and other files that change at most daily. */
  daily: 24 * 60 * 60,
} as const;
