/** Helpers for reading a loader's URL. */

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Member, bill, topic, sitting and committee pages are keyed by UUID. Check
 *  the param before querying: Postgres rejects a malformed uuid with an
 *  error, which would otherwise surface as a 500 instead of a 404. */
export function isUuid(value: string | null | undefined): value is string {
  return value != null && UUID.test(value);
}

/** The `?page=` number: a whole number from 1, whatever the URL says. */
export function pageParam(url: URL): number {
  const page = Math.floor(Number(url.searchParams.get("page") ?? 1));
  return Number.isFinite(page) && page >= 1 ? page : 1;
}

/** One page of a list query, which fetches `limit + 1` rows so the extra row
 *  says whether there is a next page. `total`, when known, gives the page count. */
export function listPage<T>(rows: readonly T[], limit: number, total?: number) {
  return {
    items: rows.slice(0, limit),
    hasMore: rows.length > limit,
    totalPages: total === undefined ? undefined : Math.ceil(total / limit),
  };
}
