import { AsyncLocalStorage } from "node:async_hooks";
import type postgres from "postgres";

/**
 * What belongs to the request being served. A Cloudflare Worker cannot reuse a
 * socket opened by another request, so each request gets its own Postgres
 * client (Hyperdrive pools the real connections behind it). `workers/app.ts`
 * opens it and runs the request inside `runWithRequestContext`; code below
 * reaches it through `db` (db.server.ts) and `sharedCacheEnabled()`.
 */
export type RequestContext = {
  sql: postgres.Sql;
  /** Write and read the Redis query cache. Only the production site does, so
   *  previews of unmerged query changes never store their result shapes. */
  sharedCache: boolean;
};

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function requestContext(): RequestContext {
  const context = storage.getStore();
  if (!context) throw new Error("No request context: database used outside a request");
  return context;
}

export function sharedCacheEnabled(): boolean {
  return storage.getStore()?.sharedCache ?? false;
}
