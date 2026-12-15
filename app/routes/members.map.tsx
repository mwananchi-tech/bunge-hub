import { Link } from "react-router";

import { CountyMap } from "~/components/CountyMap";
import { listMembersWithCounty } from "~/lib/server/queries/members.server";

import type { Route } from "./+types/members.map";

export async function loader({ request }: Route.LoaderArgs) {
  return {
    members: await listMembersWithCounty(),
    county: new URL(request.url).searchParams.get("county"),
  };
}

export function meta() {
  const description =
    "Kenya's 47 counties and 290 constituencies on one map. Pick a county to see its Senator, Woman Rep and every MP.";
  return [
    { title: "Counties & constituencies | Bunge Hub" },
    { name: "description", content: description },
    { property: "og:title", content: "Counties & constituencies | Bunge Hub" },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: "https://bunge-hub.mwananchi.tech/members/map" },
  ];
}

export default function MembersMap({ loaderData }: Route.ComponentProps) {
  return (
    <div className="page-frame py-12">
      <Link
        to="/members"
        className="inline-flex min-h-11 items-center text-[13px] font-medium text-accent hover:underline md:min-h-8"
      >
        ← Members
      </Link>
      <h1 className="mt-1 font-serif text-3xl">Counties &amp; constituencies</h1>
      <p className="mt-1 mb-6 text-sm text-muted">
        Pick a county to see who represents it in the 13th Parliament.
      </p>
      <CountyMap members={loaderData.members} initialCounty={loaderData.county} />
    </div>
  );
}
