import { useCallback } from "react";
import { Link, data, useLocation, useNavigate } from "react-router";

import {
  CommitteeSheet,
  type CommitteeTab,
  MemberList,
  ReportList,
} from "~/components/CommitteeSheet";
import { Breadcrumb } from "~/components/ui/Breadcrumb";
import { StatTile } from "~/components/ui/StatTile";
import { committeeTitle } from "~/lib/committee-name";
import { plural } from "~/lib/format";
import { isUuid } from "~/lib/route-params";
import {
  getCommittee,
  getCommitteeMembers,
  getCommitteeReportYears,
  getCommitteeReports,
} from "~/lib/server/queries/committees.server";

import type { Route } from "./+types/committees.$id";

const PREVIEW_MEMBERS = 4;
const PREVIEW_REPORTS = 3;

export async function loader({ params, request }: Route.LoaderArgs) {
  const id = params.id;
  if (!isUuid(id)) throw data("Committee not found", { status: 404 });
  const committee = await getCommittee(id);
  if (!committee) throw data("Committee not found", { status: 404 });

  const list = new URL(request.url).searchParams.get("list");
  const [members, reports, years] = await Promise.all([
    getCommitteeMembers(id),
    // All reports, so "See all" can search them in place (the largest committee has 143)
    getCommitteeReports(id, { limit: 500 }),
    getCommitteeReportYears(id),
  ]);

  return {
    committee,
    members,
    reports: reports.slice(0, 500),
    years,
    list: list === "members" || list === "reports" ? (list as CommitteeTab) : null,
  };
}

export function meta({ data }: Route.MetaArgs) {
  const c = data?.committee;
  const name = c ? committeeTitle(c.name) : "Committee";
  const description = c
    ? `${name}, ${c.house}: its ${data.members.length} members, who chairs it, and the ${c.reports} reports it has published.`
    : "A committee of Kenya's Parliament.";
  return [
    { title: `${name} | Bunge Hub` },
    { name: "description", content: description },
    { property: "og:title", content: `${name} | Bunge Hub` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    ...(c
      ? [{ property: "og:url", content: `https://bunge-hub.mwananchi.tech/committees/${c.id}` }]
      : []),
  ];
}

export default function CommitteePage({ loaderData }: Route.ComponentProps) {
  const { committee: c, members, reports, years, list } = loaderData;
  const name = committeeTitle(c.name);
  const navigate = useNavigate();
  const location = useLocation();

  const leaders = members.filter((m) => m.role !== "member");
  const mostActive = members
    .filter((m) => m.role === "member" && m.memberId)
    .sort((a, b) => b.speeches - a.speeches)
    .slice(0, PREVIEW_MEMBERS);
  const parties = partyMix(members);

  const closeSheet = useCallback(() => {
    navigate(location.pathname, { preventScrollReset: true, replace: true });
  }, [location.pathname, navigate]);

  return (
    <div className="page-frame py-12">
      <Breadcrumb
        className="mb-6"
        trail={[
          { label: "Members", to: "/members" },
          {
            label: "Committees",
            to: c.house === "Senate" ? "/committees?house=Senate" : "/committees",
          },
        ]}
        current={name}
      />
      <h1 className="mb-2 font-serif text-3xl">{name}</h1>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className="inline-flex h-5 items-center rounded-full border border-border bg-surface px-2 text-[11px] font-medium text-text">
          {c.house}
        </span>
        {c.category && <span>{c.category}</span>}
      </p>

      <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-4">
        <StatTile value={members.length} label="Members" />
        <StatTile value={c.reports} label={c.reports === 1 ? "Report" : "Reports"} />
        <StatTile value={parties.total} label={parties.total === 1 ? "Party" : "Parties"} />
      </div>

      {leaders.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 font-serif text-xl">Leadership</h2>
          <MemberList members={leaders} showRole />
        </section>
      )}

      <section className="mt-12">
        <h2 className="mb-1 font-serif text-xl">Members</h2>
        <p className="mb-4 text-sm text-muted">Most active in the House first, by speeches</p>
        <MemberList
          members={mostActive}
          showSpeeches
          className="sm:grid sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0"
        />
        <SeeAll to="?list=members">See all {members.length} members</SeeAll>
      </section>

      {parties.rows.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 font-serif text-xl">Party mix</h2>
          <PartyBars rows={parties.rows} />
        </section>
      )}

      <section className="mt-12">
        <h2 className="mb-4 font-serif text-xl">Reports</h2>
        {c.reports === 0 ? (
          <p className="text-sm text-muted">This committee hasn&apos;t published any reports.</p>
        ) : (
          <>
            {years.length > 1 && <ReportYears years={years} />}
            <div className={years.length > 1 ? "mt-6" : ""}>
              <p className="mb-2 text-xs font-medium uppercase tracking-widest text-secondary">
                Newest
              </p>
              <ReportList reports={reports.slice(0, PREVIEW_REPORTS)} />
            </div>
            {c.reports > PREVIEW_REPORTS && (
              <SeeAll to="?list=reports">See all {c.reports} reports</SeeAll>
            )}
          </>
        )}
      </section>

      {list && (
        <CommitteeSheet
          key={list}
          name={name}
          house={c.house}
          members={members}
          reports={reports}
          reportCount={c.reports}
          initialTab={list}
          onClose={closeSheet}
        />
      )}
    </div>
  );
}

function SeeAll({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      preventScrollReset
      aria-haspopup="dialog"
      className="mt-2 inline-flex h-11 items-center text-sm font-medium text-accent hover:underline md:h-8"
    >
      {children} →
    </Link>
  );
}

/** Seats per party, biggest first; past the top four, the rest share one row. */
function partyMix(
  members: { memberId: string | null; party: string | null; partyAbbreviation: string | null }[]
) {
  const counts = new Map<string, number>();
  for (const m of members) {
    if (!m.memberId) continue;
    const party = m.partyAbbreviation || m.party || "No party listed";
    counts.set(party, (counts.get(party) ?? 0) + 1);
  }
  let rows = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (rows.length > 5) {
    const rest = rows.slice(4).reduce((sum, r) => sum + r[1], 0);
    rows = [...rows.slice(0, 4), [`${rows.length - 4} other parties`, rest]];
  }
  return { total: counts.size, rows };
}

function PartyBars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(...rows.map((r) => r[1]));
  return (
    <ul className="space-y-2">
      {rows.map(([party, n]) => (
        <li
          key={party}
          className="grid grid-cols-[minmax(0,8rem)_1fr_2rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,14rem)_1fr_2rem]"
        >
          <span className="truncate">{party}</span>
          <span className="h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <span
              className="block h-full rounded-full bg-accent"
              style={{ width: `${(n / max) * 100}%` }}
            />
          </span>
          <span className="text-right tabular-nums text-muted">{n}</span>
        </li>
      ))}
    </ul>
  );
}

function ReportYears({ years }: { years: { year: number; reports: number }[] }) {
  const max = Math.max(...years.map((y) => y.reports));
  return (
    <figure>
      <figcaption className="mb-2 text-xs font-medium uppercase tracking-widest text-secondary">
        Reports per year
      </figcaption>
      <ol className="flex h-28 items-end gap-2" aria-label="Reports per year">
        {years.map((y) => (
          <li
            key={y.year}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            title={`${y.year}: ${plural(y.reports, "report", "reports")}`}
          >
            <span className="text-xs tabular-nums text-muted">{y.reports}</span>
            <span
              className="block w-full max-w-10 rounded-t bg-accent"
              style={{ height: `${Math.max(4, (y.reports / max) * 64)}px` }}
              aria-hidden="true"
            />
            <span className="text-xs tabular-nums text-muted">{y.year}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
