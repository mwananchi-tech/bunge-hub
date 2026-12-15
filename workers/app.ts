import { createRequestHandler } from "react-router";

import { EDGE_TTL_HEADER } from "~/lib/edge-cache";
import { createSql } from "~/lib/server/db.server";
import { runWithRequestContext } from "~/lib/server/request-context.server";

declare global {
  interface Env {
    /** Postgres, direct. Used when no Hyperdrive binding is configured. */
    DATABASE_URL?: string;
    /** Postgres through Hyperdrive's connection pool, when bound. */
    HYPERDRIVE?: Hyperdrive;
  }
}

declare module "react-router" {
  export interface AppLoadContext {
    cloudflare: { env: Env; ctx: ExecutionContext };
  }
}

/** The live site. Only it reads and writes the shared caches (the edge cache
 *  and Redis); workers.dev and preview URLs always render fresh. */
const PRODUCTION_HOST = "bunge-hub.mwananchi.tech";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE
);

/** Runs `onDone` once the body has been sent (or at once if there is none). */
function whenSent(response: Response, onDone: () => void): Response {
  if (!response.body) {
    onDone();
    return response;
  }
  const body = response.body.pipeThrough(
    new TransformStream({
      flush() {
        onDone();
      },
    })
  );
  return new Response(body, response);
}

/** What browsers get: no internal header, and always revalidate. */
function forBrowser(response: Response, cacheStatus?: "HIT" | "MISS"): Response {
  const out = new Response(response.body, response);
  if (out.headers.has(EDGE_TTL_HEADER) || cacheStatus === "HIT") {
    out.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  }
  out.headers.delete(EDGE_TTL_HEADER);
  if (cacheStatus) out.headers.set("X-Edge-Cache", cacheStatus);
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const production = new URL(request.url).hostname === PRODUCTION_HOST;
    // Cloudflare's Cache API only works on a custom domain, and only GETs are
    // shared (see lib/edge-cache.ts).
    const cache =
      production && request.method === "GET"
        ? // Workers' CacheStorage has `default`; the DOM's type doesn't know it.
          (caches as unknown as { default: Cache }).default
        : null;

    if (cache) {
      const hit = await cache.match(request);
      if (hit) return forBrowser(hit, "HIT");
    }

    const connectionString = env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
    if (!connectionString) {
      return new Response("The database is not configured.", { status: 500 });
    }
    const sql = createSql(connectionString);

    let response = await runWithRequestContext({ sql, sharedCache: production }, () =>
      requestHandler(request, { cloudflare: { env, ctx } })
    );
    // Close this request's connection once the page has finished streaming.
    response = whenSent(response, () => ctx.waitUntil(sql.end({ timeout: 5 })));

    const ttl = Number(response.headers.get(EDGE_TTL_HEADER));
    if (cache && response.status === 200 && ttl > 0 && response.body) {
      const [toBrowser, toCache] = response.body.tee();
      const stored = new Response(toCache, response);
      stored.headers.set("Cache-Control", `public, max-age=${ttl}`);
      stored.headers.delete(EDGE_TTL_HEADER);
      ctx.waitUntil(cache.put(request, stored));
      return forBrowser(new Response(toBrowser, response), "MISS");
    }
    return forBrowser(response);
  },
} satisfies ExportedHandler<Env>;
