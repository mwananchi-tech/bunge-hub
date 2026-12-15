import { Link } from "react-router";

import { Breadcrumb } from "~/components/ui/Breadcrumb";
import { committeeTitle } from "~/lib/committee-name";
import { plural } from "~/lib/format";
import { listCommittees } from "~/lib/server/queries/committees.server";

import type { Route } from "./+types/committees._index";

const HOUSES = ["National Assembly", "Senate"] as const;

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const house = url.searchParams.get("house") === "Senate" ? "Senate" : "National Assembly";
  const all = await listCommittees();
  const counts = Object.fromEntries(
    HOUSES.map((h) => [h, all.filter((c) => c.house === h).length])
  ) as Record<(typeof HOUSES)[number], number>;

  // Parliament's own groups ("Departmental Committees", "Standing Committees"), in order
  const groups: { name: string; committees: (typeof all)[number][] }[] = [];
  for (const c of all.filter((c) => c.house === house)) {
    const name = c.category ?? "Other committees";
    const group = groups.find((g) => g.name === name);
    if (group) group.committees.push(c);
    else groups.push({ name, committees: [c] });
  }
  return { house, counts, total: all.length, groups };
}

export function meta() {
  const description =
    "Every committee in Kenya's 13th Parliament: who sits on each one, who chairs it, and the reports it has published.";
  return [
    { title: "Committees | Bunge Hub" },
    { name: "description", content: description },
    { property: "og:title", content: "Committees | Bunge Hub" },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: "https://bunge-hub.mwananchi.tech/committees" },
  ];
}

export default function Committees({ loaderData }: Route.ComponentProps) {
  const { house, counts, total, groups } = loaderData;

  return (
    <div className="page-frame py-12">
      <Breadcrumb
        className="mb-6"
        trail={[{ label: "Members", to: "/members" }]}
        current="Committees"
      />
      <h1 className="mb-1 font-serif text-3xl">Committees</h1>
      <p className="text-sm text-muted">
        13th Parliament · {total} committees. Small groups of Members who look closely at one
        subject or job for their House and report back.
      </p>

      <div className="mt-6 flex gap-2" aria-label="House">
        {HOUSES.map((h) => (
          <Link
            key={h}
            to={h === "Senate" ? "?house=Senate" : "?"}
            preventScrollReset
            replace
            aria-current={h === house ? "true" : undefined}
            className={`inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors md:h-8 md:px-3 ${
              h === house
                ? "border-accent bg-accent-subtle font-medium text-accent"
                : "border-border bg-bg text-text hover:border-accent"
            }`}
          >
            {h} <span className="text-muted">{counts[h]}</span>
          </Link>
        ))}
      </div>

      {groups.map((g) => (
        <section key={g.name} className="mt-12">
          <h2 className="mb-4 font-serif text-xl">{g.name}</h2>
          <ul className="grid divide-y divide-border sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0">
            {g.committees.map((c) => (
              <li
                key={c.id}
                className="sm:border-b sm:border-border sm:last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
              >
                <Link
                  to={`/committees/${c.id}`}
                  className="group flex min-h-14 items-center justify-between gap-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium group-hover:text-accent">
                      {committeeTitle(c.name)}
                    </span>
                    <span className="block text-xs text-muted">
                      {c.members} members · {plural(c.reports, "report", "reports")}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-muted">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
