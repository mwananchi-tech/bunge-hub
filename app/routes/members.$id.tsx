import { useCallback } from "react";
import { Link, data, redirect, useLocation, useNavigate } from "react-router";

import { ActivityGrid } from "~/components/ActivityGrid";
import { CommitteeSheet } from "~/components/CommitteeSheet";
import { MemberAvatar } from "~/components/MemberAvatar";
import { SeatChip } from "~/components/SeatChip";
import { Breadcrumb } from "~/components/ui/Breadcrumb";
import { InfoTooltip } from "~/components/ui/InfoTooltip";
import { Pagination } from "~/components/ui/Pagination";
import { committeeShortName, committeeTitle } from "~/lib/committee-name";
import { formatMemberName } from "~/lib/member-name";
import { type SeatKind, memberSeat } from "~/lib/member-seat";
import { getFromParam } from "~/lib/navigation";
import {
  getCommittee,
  getCommitteeMembers,
  getCommitteeReports,
  getMemberCommittees,
} from "~/lib/queries/committees.server";
import {
  getHouseSittingCount,
  getMemberActivityByDay,
  getMemberBillCount,
  getMemberBills,
  getMemberById,
  getMemberSponsoredBills,
  getMemberStats,
  getMemberTopTopics,
  getMemberTopicCount,
  getMemberTopics,
  resolveLegacyMemberSlug,
} from "~/lib/queries/members.server";

import type { Route } from "./+types/members.$id";

const BILL_LIMIT = 20;
const TOPIC_LIMIT = 30;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Tab = "sponsored" | "bills" | "topics";

export async function loader({ params, request }: Route.LoaderArgs) {
  const routeParam = decodeURIComponent(params.id!);
  const url = new URL(request.url);
  const isUuid = UUID.test(routeParam);
  if (!isUuid) {
    const matches = await resolveLegacyMemberSlug(routeParam);
    if (matches.length > 1) throw data("Member route is ambiguous", { status: 409 });
    if (matches.length === 1) throw redirect(`/members/${matches[0]}${url.search}`, 308);
    throw data("Member not found", { status: 404 });
  }

  const member = await getMemberById(routeParam);
  if (!member) throw data("Member not found", { status: 404 });
  if (routeParam !== member.id) throw redirect(`/members/${member.id}${url.search}`, 308);

  // Which list under the chart is open. Pagination applies to that list only.
  const tab = url.searchParams.get("tab") as Tab | null;
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const from = getFromParam(url, "/members");
  // ?committee=<id> opens that committee in a pop-up over the profile
  const committeeId = url.searchParams.get("committee");

  const [
    stats,
    sponsored,
    billCount,
    topicCount,
    activity,
    topTopics,
    houseSittings,
    billRows,
    topicRows,
    memberCommittees,
    openCommittee,
  ] = await Promise.all([
    getMemberStats(member.id),
    getMemberSponsoredBills(member.id),
    getMemberBillCount(member.id),
    getMemberTopicCount(member.id),
    getMemberActivityByDay(member.id),
    getMemberTopTopics(member.id, 3),
    getHouseSittingCount(member.house),
    getMemberBills(member.id, tab === "bills" ? page : 1, BILL_LIMIT),
    getMemberTopics(member.id, tab === "topics" ? page : 1, TOPIC_LIMIT),
    getMemberCommittees(member.id),
    committeeId && UUID.test(committeeId) ? loadCommittee(committeeId) : null,
  ]);

  // Today in Nairobi, as YYYY-MM-DD, so the grid ends on the right day.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });

  return {
    member,
    stats,
    sponsored,
    billCount,
    topicCount,
    activity,
    topTopics,
    houseSittings,
    today,
    bills: billRows.slice(0, BILL_LIMIT),
    billsHasMore: billRows.length > BILL_LIMIT,
    topics: topicRows.slice(0, TOPIC_LIMIT),
    topicsHasMore: topicRows.length > TOPIC_LIMIT,
    tab,
    page,
    from,
    memberCommittees,
    openCommittee,
  };
}

/** A committee and everything its pop-up shows. The report cap sits well above
 *  the largest committee's count (143), so the pop-up can search them all. */
async function loadCommittee(id: string) {
  const committee = await getCommittee(id);
  if (!committee) return null;
  const [members, reports] = await Promise.all([
    getCommitteeMembers(id),
    getCommitteeReports(id, { limit: 500 }),
  ]);
  return { ...committee, reportCount: committee.reports, members, reports: reports.slice(0, 500) };
}

export function meta({ data }: Route.MetaArgs) {
  const m = data?.member;
  const name = m ? formatMemberName(m.name) : "Member";
  const details = [m?.party, m?.constituency, m?.house].filter(Boolean).join(", ");
  const description = `Parliamentary profile for ${name}${details ? ` (${details})` : ""}. Speeches, bills sponsored, and committee memberships in Kenya's 13th Parliament.`;
  return [
    { title: `${name} | Bunge Hub` },
    { name: "description", content: description },
    { property: "og:title", content: `${name} | Bunge Hub` },
    { property: "og:description", content: description },
    { property: "og:type", content: "profile" },
    ...(m?.id
      ? [{ property: "og:url", content: `https://bunge-hub.mwananchi.tech/members/${m.id}` }]
      : []),
    ...(m?.photoUrl?.startsWith("https://fra1.digitaloceanspaces.com/")
      ? [{ property: "og:image", content: m.photoUrl }]
      : []),
  ];
}

export default function MemberProfile({ loaderData }: Route.ComponentProps) {
  const {
    member: m,
    stats,
    sponsored,
    billCount,
    topicCount,
    activity,
    topTopics,
    houseSittings,
    today,
    bills,
    billsHasMore,
    topics,
    topicsHasMore,
    tab,
    page,
    memberCommittees,
    openCommittee,
  } = loaderData;
  const navigate = useNavigate();
  const location = useLocation();
  const committeeHref = (id: string) => {
    const params = new URLSearchParams(location.search);
    params.set("committee", id);
    return `?${params}`;
  };
  const closeCommittee = useCallback(() => {
    const params = new URLSearchParams(location.search);
    params.delete("committee");
    const search = params.toString();
    navigate(search ? `?${search}` : location.pathname, {
      preventScrollReset: true,
      replace: true,
    });
  }, [location.search, location.pathname, navigate]);

  const positions: string[] = m.positions ?? [];
  const committees: string[] = m.committees ?? [];
  const displayName = formatMemberName(m.name);
  const firstName = displayName.split(" ")[0];
  const primaryPosition =
    positions.find((p) => !p.startsWith("A member of the"))?.replace(/^Elected to be /, "") ?? null;
  const seat = memberSeat({ house: m.house, constituency: m.constituency, county: m.county });
  const sittingsAttended = stats?.sittingsAttended ?? 0;
  const bio = parseBiography(m.biography);

  return (
    <div className="page-frame py-12">
      <Breadcrumb
        className="mb-6"
        trail={[{ label: "Members", to: loaderData.from }]}
        current={displayName}
      />

      {/* Header */}
      <div className="flex gap-6">
        <MemberAvatar
          name={displayName}
          src={m.photoUrl}
          className={`w-24 h-24 rounded-full object-cover shrink-0 border-2 border-border${
            m.standingEnd === "deceased" ? " grayscale" : ""
          }`}
          fallbackClassName="font-serif text-3xl"
        />
        <div className="min-w-0">
          <h1 className="font-serif text-3xl mb-1">{displayName}</h1>
          {m.standingEnd && (
            <p className="text-sm mb-2 flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-xs font-medium ${
                  m.standingEnd === "deceased"
                    ? "bg-text text-bg"
                    : "bg-surface text-muted border border-border"
                }`}
              >
                {standingLabel(m.standingEnd)}
              </span>
              {m.standingEndedOn && (
                <span className="text-muted">
                  {new Date(m.standingEndedOn).toLocaleDateString("en-KE", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              )}
              {m.standingSourceUrl && (
                <a
                  href={m.standingSourceUrl}
                  className="underline text-muted"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Official notice
                </a>
              )}
            </p>
          )}

          {/* Seat, place and House on one line; the party on its own line with a building icon */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            {seat ? (
              <SeatChip kind={seat.kind} label={seat.label} />
            ) : (
              m.constituency && <span>{m.constituency}</span>
            )}
            <span>{[seat?.place?.split(" · ")[0], m.house].filter(Boolean).join(" · ")}</span>
          </div>
          {m.party && (
            <p className="mt-2 flex items-start gap-2 text-sm text-muted">
              <PartyIcon />
              <span>{m.party}</span>
            </p>
          )}

          <div className="flex flex-wrap items-end gap-x-8 gap-y-3 mt-4">
            <Stat label="Sittings" value={sittingsAttended} />
            <Stat label="Speeches" value={stats?.totalSpeeches ?? 0} />
            <Stat label="Bills debated" value={billCount} />
            <Stat label="Topics raised" value={topicCount} />
            <div className="pb-1">
              <InfoTooltip
                text="These figures are derived from the official Hansard. They reflect recorded activity and may not capture every contribution. Occasional name variations in transcripts can affect matching."
                width="w-64"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Profile summary: the member's facts in one gold frame */}
      <section className="mt-12">
        <h2 className="font-serif text-xl mb-4">Profile summary</h2>
        <dl className="grid gap-x-6 gap-y-4 rounded bg-secondary-subtle p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Position" value={seatPosition(seat?.kind)} />
          {primaryPosition && <Fact label="Role" value={primaryPosition} />}
          {m.party && (
            <Fact
              label="Party"
              value={m.partyAbbreviation ? `${m.party} (${m.partyAbbreviation})` : m.party}
            />
          )}
          {seat?.kind === "mp" && seat.place ? (
            <>
              <Fact label="Constituency" value={seat.place.split(" · ")[0]} />
              {seat.place.includes(" · ") && (
                <Fact label="County" value={seat.place.split(" · ")[1]} />
              )}
            </>
          ) : (
            seat?.place && <Fact label="Represents" value={seat.place} />
          )}
          <Fact label="House" value={m.house} />
          <Fact label="Parliament" value="13th Parliament (2022 to 2027)" />
          {memberCommittees.length > 0 ? (
            <div className="sm:col-span-2 lg:col-span-4">
              <dt className={EYEBROW}>Committees</dt>
              <dd className="mt-2 flex flex-wrap gap-2">
                {memberCommittees.map((c) => (
                  <Link
                    key={c.id}
                    to={committeeHref(c.id)}
                    preventScrollReset
                    aria-haspopup="dialog"
                    className="rounded border border-border bg-bg px-2 py-1 text-xs text-muted transition-colors hover:border-accent"
                  >
                    {committeeShortName(c.name)}
                  </Link>
                ))}
              </dd>
            </div>
          ) : (
            committees.length > 0 && (
              <div className="sm:col-span-2 lg:col-span-4">
                <dt className={EYEBROW}>Committees</dt>
                <dd className="mt-2 flex flex-wrap gap-2">
                  {committees.map((c, i) => {
                    const clean = committeeName(c);
                    return (
                      <Link
                        key={i}
                        to={`/members?committee=${encodeURIComponent(clean)}&house=${encodeURIComponent(m.house)}`}
                        className="rounded border border-border bg-bg px-2 py-1 text-xs text-muted transition-colors hover:border-accent"
                      >
                        {clean}
                      </Link>
                    );
                  })}
                </dd>
              </div>
            )
          )}
        </dl>
      </section>

      {/* Topics most interested in */}
      {topTopics.length > 0 && (
        <section className="mt-12">
          <h2 className="font-serif text-xl mb-1">Topics most interested in</h2>
          <p className="text-sm text-muted mb-4">The topics they spoke on most</p>
          <div className="flex flex-wrap gap-2">
            {topTopics.map((t) => (
              <Link
                key={t.id}
                to={`/topics/${t.id}`}
                className="text-xs px-2 py-1 rounded border border-border text-muted transition-colors hover:border-accent"
              >
                {t.title}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Activity in Parliament */}
      <section className="mt-12">
        <h2 className="font-serif text-xl mb-1">Activity in Parliament</h2>
        <p className="max-w-2xl mb-4">
          {houseSittings > 0 && (
            <>
              {displayName} spoke in{" "}
              <strong className="font-semibold">
                {sittingsAttended.toLocaleString()} of {houseSittings.toLocaleString()} sittings
              </strong>
              .{" "}
            </>
          )}
          Here is {firstName}&rsquo;s activity since the current Parliament began in September 2022.
          Hover or tap a square to see more.
        </p>
        <ActivityGrid days={activity} today={today} />

        <div className="mt-6 space-y-3">
          {topicCount > 0 && (
            <ListToggle
              label={`See all ${plural(topicCount, "topic", "topics")}`}
              open={tab === "topics"}
            >
              <div className="divide-y divide-border">
                {topics.map((t: any) => (
                  <Row
                    key={t.id}
                    to={`/topics/${t.id}`}
                    title={t.title}
                    meta={[t.sectionType, fmt(t.date), t.house]}
                    count={t.speechCount}
                  />
                ))}
              </div>
              <Pagination
                page={tab === "topics" ? page : 1}
                hasMore={topicsHasMore}
                searchStr="tab=topics"
              />
            </ListToggle>
          )}

          {billCount > 0 && (
            <ListToggle
              label={`See ${plural(billCount, "bill", "bills")} debated`}
              open={tab === "bills"}
            >
              <div className="divide-y divide-border">
                {bills.map((b: any) => (
                  <Row
                    key={b.id}
                    to={`/bills/${b.id}`}
                    title={b.name}
                    meta={[
                      b.billNumber,
                      b.stages?.filter(Boolean).join(", "),
                      `${fmt(b.firstSeen)}${b.firstSeen !== b.lastSeen ? ` – ${fmt(b.lastSeen)}` : ""}`,
                    ]}
                    count={b.speeches}
                  />
                ))}
              </div>
              <Pagination
                page={tab === "bills" ? page : 1}
                hasMore={billsHasMore}
                searchStr="tab=bills"
              />
            </ListToggle>
          )}

          {sponsored.length > 0 && (
            <ListToggle
              label={`See ${plural(sponsored.length, "bill", "bills")} sponsored`}
              open={tab === "sponsored"}
            >
              <div className="divide-y divide-border">
                {sponsored.map((b: any) => (
                  <Row
                    key={b.id}
                    to={`/bills/${b.id}`}
                    title={b.name}
                    meta={[b.billNumber, b.year, b.stages?.filter(Boolean).join(", ")]}
                    count={b.sittings ?? 0}
                    unit="sittings"
                  />
                ))}
              </div>
            </ListToggle>
          )}
        </div>
      </section>

      {/* About: education and career from Parliament's website */}
      {bio.length > 0 && (
        <section className="mt-12">
          <h2 className="font-serif text-xl mb-1">About</h2>
          {bio.map((group) => (
            <div key={group.label} className="mt-6 first-of-type:mt-4">
              <h3 className={EYEBROW}>{group.label}</h3>
              <ul className="mt-2">
                {group.items.map((item, i) => (
                  <li
                    key={i}
                    className="flex flex-col gap-0 py-1 text-sm sm:flex-row sm:justify-between sm:gap-4"
                  >
                    <span>{item.text}</span>
                    {item.years && (
                      <span className="shrink-0 text-muted tabular-nums">{item.years}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="mt-4 text-xs text-muted">
            From the member&rsquo;s page on the Parliament of Kenya website.
          </p>
        </section>
      )}

      {openCommittee && (
        <CommitteeSheet
          key={openCommittee.id}
          name={committeeTitle(openCommittee.name)}
          house={openCommittee.house}
          members={openCommittee.members}
          reports={openCommittee.reports}
          reportCount={openCommittee.reportCount}
          hereId={m.id}
          onClose={closeCommittee}
          footerLink={
            <Link
              to={`/committees/${openCommittee.id}`}
              className="inline-flex h-11 items-center font-medium text-accent hover:underline md:h-8"
            >
              View more on this committee →
            </Link>
          }
        />
      )}
    </div>
  );
}

/** The eyebrow label: small uppercase text above a group. Gold-brown, the secondary text colour. */
const EYEBROW = "text-xs font-medium uppercase tracking-widest text-secondary";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className={EYEBROW}>{label}</dt>
      <dd className="mt-1 text-sm">{value}</dd>
    </div>
  );
}

/** A columned building, for the party line. Drawn inline so it costs nothing to load. */
function PartyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="mt-0.5 shrink-0 text-secondary"
    >
      <path d="M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2 10l10-6 10 6z" />
    </svg>
  );
}

function seatPosition(kind: SeatKind | undefined) {
  switch (kind) {
    case "mp":
      return "MP (elected)";
    case "woman-rep":
      return "Woman Representative";
    case "senator":
      return "Senator (elected)";
    case "nominated-mp":
      return "Nominated MP";
    case "nominated-senator":
      return "Nominated Senator";
    default:
      return "Speaker";
  }
}

/**
 * Parliament's biographies read "Education: A 2018 to 2021; B 2002 to 2005. Career & Experience: C 2006 to 2017".
 * Split them into labelled lists with the years pulled out. Anything that doesn't fit is left out.
 */
function parseBiography(raw: string | null | undefined) {
  if (!raw) return [];
  const groups: { label: string; items: { text: string; years: string | null }[] }[] = [];
  const pieces = raw.split(/(Education|Career & Experience):/);
  for (let i = 1; i < pieces.length; i += 2) {
    const label = pieces[i] === "Education" ? "Education" : "Career";
    const items = pieces[i + 1]
      .trim()
      .replace(/\.\s*$/, "")
      .split(/;\s*/)
      .map((e) => e.trim().replace(/\.$/, ""))
      .filter(Boolean)
      .map((e) => {
        const match = e.match(/^(.*?)\s+(\d{4}\s+to\s+\d{4}|\d{4})$/);
        return match ? { text: match[1], years: match[2] } : { text: e, years: null };
      });
    if (items.length) groups.push({ label, items });
  }
  return groups;
}

/** A closed list under the chart. Opens on click; open on load when the URL asks for it. */
function ListToggle({
  label,
  open,
  children,
}: {
  label: string;
  open: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-accent hover:underline [&::-webkit-details-marker]:hidden">
        <span className="text-xs transition-transform group-open:rotate-90">▶</span>
        {label}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function Row({
  to,
  title,
  meta,
  count,
  unit = "speeches",
}: {
  to: string;
  title: string;
  meta: (string | number | null | undefined)[];
  count: number;
  unit?: string;
}) {
  const parts = meta.filter((x) => x !== null && x !== undefined && x !== "");
  return (
    <div className="py-4 flex items-start gap-4">
      <div className="flex-1 min-w-0">
        <Link to={to} className="text-sm font-medium text-accent hover:underline">
          {title}
        </Link>
        {parts.length > 0 && <div className="text-xs mt-1 text-muted">{parts.join(" · ")}</div>}
      </div>
      <div className="shrink-0 text-right">
        <div className="text-sm font-semibold">{count}</div>
        <div className="text-xs text-muted">{unit}</div>
      </div>
    </div>
  );
}

function plural(n: number, one: string, many: string) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/** "A member of the Education Committee." or "Member of the Education" → "Education" */
function committeeName(raw: string) {
  return raw
    .replace(/^(The )?(Chair(person)?|Vice[- ]Chair(person)?|A member|Member) of the /i, "")
    .replace(/ committee\.?$/i, "")
    .trim();
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="font-serif text-2xl leading-tight">{Number(value).toLocaleString()}</div>
      <div className="text-sm text-muted">{label}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="py-10 text-center text-sm" style={{ color: "var(--color-muted)" }}>
      {text}
    </p>
  );
}

function fmt(d: string) {
  return new Date(d).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Why a member stopped serving, in plain words. */
function standingLabel(standingEnd: string) {
  switch (standingEnd) {
    case "deceased":
      return "Died in office";
    case "resigned":
      return "Resigned";
    case "recalled":
      return "Recalled";
    default:
      return "No longer serving";
  }
}
