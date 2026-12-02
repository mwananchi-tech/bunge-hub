import { redirect } from "react-router";

import type { Route } from "./+types/members.map";

/** The county map now lives on the Members page itself. Old links (and a
 *  shared `?county=` selection) carry over. */
export function loader({ request }: Route.LoaderArgs) {
  const county = new URL(request.url).searchParams.get("county");
  return redirect(county ? `/members?county=${encodeURIComponent(county)}` : "/members", 301);
}
