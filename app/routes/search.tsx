import { data } from "react-router";

import { EDGE_TTL, EDGE_TTL_HEADER } from "~/lib/edge-cache";
import { search } from "~/lib/server/queries/search.server";

import type { Route } from "./+types/search";

export async function loader({ request }: Route.LoaderArgs) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  const results = await search(q);
  // The palette asks for the same few prefixes over and over; let the edge
  // answer repeats.
  return data({ results }, { headers: { [EDGE_TTL_HEADER]: String(EDGE_TTL.list) } });
}
