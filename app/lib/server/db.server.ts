import postgres from "postgres";

import { requestContext } from "~/lib/server/request-context.server";

/** A Postgres client for one request. postgres.js connects lazily, so a page
 *  that runs no query opens no connection. */
export function createSql(connectionString: string): postgres.Sql {
  return postgres(connectionString, {
    // Hyperdrive pools connections, so one request needs only a few.
    max: 5,
    transform: postgres.camel,
    connection: {
      search_path: "public",
    },
  });
}

/**
 * The current request's client, used exactly like a postgres.js `sql`:
 * db`select …`, db(rows), db.unsafe(…). Every call is forwarded to the client
 * that `workers/app.ts` opened for this request.
 */
export const db = new Proxy((() => {}) as unknown as postgres.Sql, {
  apply(_target, _this, args: unknown[]) {
    return (requestContext().sql as unknown as (...a: unknown[]) => unknown)(...args);
  },
  get(_target, prop) {
    const sql = requestContext().sql;
    const value = Reflect.get(sql, prop, sql);
    return typeof value === "function" ? value.bind(sql) : value;
  },
});
