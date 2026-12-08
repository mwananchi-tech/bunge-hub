import { useCallback, useEffect, useRef, useState } from "react";
import { Link, data, redirect, useLocation, useNavigate, useSearchParams } from "react-router";

import { ActivityGrid } from "~/components/ActivityGrid";
import { CommitteeSheet } from "~/components/CommitteeSheet";
import { MemberAvatar } from "~/components/MemberAvatar";
import { SeatChip } from "~/components/SeatChip";
import { Breadcrumb } from "~/components/ui/Breadcrumb";
import { ButtonLink } from "~/components/ui/Button";
import { FilterChip } from "~/components/ui/FilterSheet";
import { InfoTooltip } from "~/components/ui/InfoTooltip";
import { ListSheet } from "~/components/ui/ListSheet";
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
  getMemberTopicSections,
  getMemberTopics,
  resolveLegacyMemberSlug,
} from "~/lib/queries/members.server";
import { TOPIC_TYPES, topicTypeByKey } from "~/lib/topic-types";

import type { Route } from "./+types/members.$id";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Rows shown on the page under each list; the rest open in a pop-up. */
const PREVIEW = 3;
/** Rows the pop-up shows at first, and adds with each "Show more". */
const STEP = 20;

const LISTS = ["topics", "bills", "sponsored"] as const;
type ListKey = (typeof LISTS)[number];
const LIST_LABELS: Record<ListKey, string> = {
  topics: "Topics",
  bills: "Bills debated",
  sponsored: "Bills sponsored",
};

/** Does a section name match a topic kind's ILIKE pattern? Same rule as the database. */
function matchesPattern(value: string, pattern: string) {
  const re = pattern
    .toLowerCase()
    .split("%")
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${re}$`).test(value.toLowerCase());
}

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

  // Which list is open in the pop-up (old ?tab= links still work), with its search and kind.
  const asked = url.searchParams.get("list") ?? url.searchParams.get("tab");
  const list = (LISTS as readonly string[]).includes(asked ?? "") ? (asked as ListKey) : null;
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const type = list === "topics" ? topicTypeByKey(url.searchParams.get("type")) : null;
  const show = Math.min(
    500,
    Math.max(STEP, Math.floor(Number(url.searchParams.get("show")) || STEP))
  );
  const from = getFromParam(url, "/members");
  // ?committee=<id> opens that committee in a pop-up over the profile
  const committeeId = url.searchParams.get("committee");

  const [
    stats,
    sponsored,
    billCount,
    topicSections,
    activity,
    topTopics,
    houseSittings,
    billPreview,
    topicPreview,
    listRows,
    memberCommittees,
    openCommittee,
  ] = await Promise.all([
    getMemberStats(member.id),
    getMemberSponsoredBills(member.id),
    getMemberBillCount(member.id),
    getMemberTopicSections(member.id),
    getMemberActivityByDay(member.id),
    getMemberTopTopics(member.id, 3),
    getHouseSittingCount(member.house),
    getMemberBills(member.id, { limit: PREVIEW }),
    getMemberTopics(member.id, { limit: PREVIEW }),
    list === "topics"
      ? getMemberTopics(member.id, { limit: show, q, typePattern: type?.pattern ?? null })
      : list === "bills"
        ? getMemberBills(member.id, { limit: show, q })
        : null,
    getMemberCommittees(member.id),
    committeeId && UUID.test(committeeId) ? loadCommittee(committeeId) : null,
  ]);

  // Topics counted once each (name variants and duplicate pages collapsed), split by kind.
  const topicCount = topicSections.reduce((n, r) => n + r.count, 0);
  const topicTypes = TOPIC_TYPES.map((t) => ({
    key: t.key,
    label: t.label,
    count: topicSections
      .filter((r) => matchesPattern(r.sectionType ?? "", t.pattern))
      .reduce((n, r) => n + r.count, 0),
  })).filter((t) => t.count > 0);

  // Sponsored bills are few, so the search runs here rather than in the database.
  const sponsoredMatches =
    list === "sponsored" && q
      ? sponsored.filter((b) => String(b.name).toLowerCase().includes(q.toLowerCase()))
      : sponsored;
  const rows = list === "sponsored" ? sponsoredMatches.slice(0, show + 1) : (listRows ?? []);

  // How many rows the open list has in all; unknown while searching topics or bills.
  const listTotal =
    list === "topics"
      ? q
        ? null
        : type
          ? (topicTypes.find((t) => t.key === type.key)?.count ?? 0)
          : topicCount
      : list === "bills"
        ? q
          ? null
          : billCount
        : list === "sponsored"
          ? sponsoredMatches.length
          : null;

  // Today in Nairobi, as YYYY-MM-DD, so the grid ends on the right day.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });

  return {
    member,
    stats,
    sponsored: sponsored.slice(0, PREVIEW),
    sponsoredCount: sponsored.length,
    billCount,
    topicCount,
    topicTypes,
    activity,
    topTopics,
    houseSittings,
    today,
    billPreview: billPreview.slice(0, PREVIEW),
    topicPreview: topicPreview.slice(0, PREVIEW),
    sheet: list
      ? {
          list,
          q,
          type: type?.key ?? null,
          show,
          rows: rows.slice(0, show),
          hasMore: rows.length > show,
          total: listTotal,
        }
      : null,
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
    sponsoredCount,
    billCount,
    topicCount,
    topicTypes,
    activity,
    topTopics,
    houseSittings,
    today,
    billPreview,
    topicPreview,
    sheet,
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

  // Links that change the pop-up keep the rest of the address (for example ?activity=2025).
  const [params] = useSearchParams();
  const hrefWith = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    next.delete("tab");
    next.delete("page");
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    const str = next.toString();
    return str ? `?${str}` : "?";
  };
  const closeSheet = useCallback(() => {
    const next = new URLSearchParams(params);
    for (const k of ["list", "tab", "page", "q", "type", "show"]) next.delete(k);
    const str = next.toString();
    navigate(str ? `?${str}` : "?", { preventScrollReset: true, replace: true });
  }, [params, navigate]);
  // Topic and bill pages link back here, with the pop-up open where the reader left it.
  const backHere = (() => {
    const next = new URLSearchParams(params);
    for (const k of ["from", "tab", "page"]) next.delete(k);
    const str = next.toString();
    return `/members/${m.id}${str ? `?${str}` : ""}`;
  })();
  const withFrom = (path: string) => `${path}?from=${encodeURIComponent(backHere)}`;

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
                to={withFrom(`/topics/${t.id}`)}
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

        {/* Newest 3 of each list; "See all" opens the whole list in a pop-up */}
        {topicCount > 0 && (
          <ListPreview
            label={LIST_LABELS.topics}
            count={topicCount}
            seeAll={`See all ${plural(topicCount, "topic", "topics")}`}
            seeAllHref={hrefWith({ list: "topics", q: null, type: null, show: null })}
          >
            {topicPreview.map((t) => (
              <TopicRow key={t.id} t={t as TopicItem} to={withFrom(`/topics/${t.id}`)} />
            ))}
          </ListPreview>
        )}
        {billCount > 0 && (
          <ListPreview
            label={LIST_LABELS.bills}
            count={billCount}
            seeAll={`See all ${plural(billCount, "bill", "bills")} debated`}
            seeAllHref={hrefWith({ list: "bills", q: null, type: null, show: null })}
          >
            {billPreview.map((b) => (
              <BillRow key={b.id} b={b as BillItem} to={withFrom(`/bills/${b.id}`)} />
            ))}
          </ListPreview>
        )}
        {sponsoredCount > 0 && (
          <ListPreview
            label={LIST_LABELS.sponsored}
            count={sponsoredCount}
            seeAll={`See all ${plural(sponsoredCount, "bill", "bills")} sponsored`}
            seeAllHref={hrefWith({ list: "sponsored", q: null, type: null, show: null })}
          >
            {sponsored.map((b) => (
              <SponsoredRow key={b.id} b={b as SponsoredItem} to={withFrom(`/bills/${b.id}`)} />
            ))}
          </ListPreview>
        )}
      </section>

      {sheet && (
        <ListSheet
          title={`${LIST_LABELS[sheet.list]} · ${(sheet.list === "topics" ? topicCount : sheet.list === "bills" ? billCount : sponsoredCount).toLocaleString()}`}
          subtitle={`${displayName}, newest first`}
          onClose={closeSheet}
          controls={
            <>
              <SheetSearch
                key={sheet.list}
                value={sheet.q}
                placeholder={`Search ${LIST_LABELS[sheet.list].toLowerCase()}`}
                onSearch={(q) =>
                  navigate(hrefWith({ q: q || null, show: null }), {
                    preventScrollReset: true,
                    replace: true,
                  })
                }
              />
              {sheet.list === "topics" && topicTypes.length > 1 && (
                <div
                  className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0 [&>*]:shrink-0"
                  role="group"
                  aria-label="Kind of topic"
                >
                  {[{ key: null, label: "All", count: topicCount }, ...topicTypes].map((t) => (
                    <FilterChip
                      key={t.key ?? "all"}
                      selected={sheet.type === t.key}
                      onClick={() =>
                        navigate(hrefWith({ type: t.key, show: null }), {
                          preventScrollReset: true,
                          replace: true,
                        })
                      }
                    >
                      {t.label} <span className="ml-1 opacity-70">{t.count.toLocaleString()}</span>
                    </FilterChip>
                  ))}
                </div>
              )}
            </>
          }
          footer={
            <>
              <span>
                {sheet.total === null
                  ? `Showing ${sheet.rows.length.toLocaleString()}${sheet.hasMore ? "" : " found"}`
                  : `Showing ${sheet.rows.length.toLocaleString()} of ${sheet.total.toLocaleString()}`}
              </span>
              {sheet.hasMore && (
                <ButtonLink
                  to={hrefWith({ show: String(sheet.show + STEP) })}
                  preventScrollReset
                  replace
                  className="h-11 md:h-8"
                >
                  Show more
                </ButtonLink>
              )}
            </>
          }
        >
          {sheet.rows.length === 0 ? (
            <p className="py-6 text-sm text-muted">
              {sheet.q
                ? `No ${LIST_LABELS[sheet.list].toLowerCase()} match \u201c${sheet.q}\u201d.`
                : `No ${LIST_LABELS[sheet.list].toLowerCase()} of this kind yet.`}
            </p>
          ) : (
            <div className="divide-y divide-border">
              {sheet.rows.map((r) =>
                sheet.list === "topics" ? (
                  <TopicRow key={r.id} t={r as TopicItem} to={withFrom(`/topics/${r.id}`)} />
                ) : sheet.list === "bills" ? (
                  <BillRow key={r.id} b={r as BillItem} to={withFrom(`/bills/${r.id}`)} />
                ) : (
                  <SponsoredRow key={r.id} b={r as SponsoredItem} to={withFrom(`/bills/${r.id}`)} />
                )
              )}
            </div>
          )}
        </ListSheet>
      )}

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

/** One list under the grid: a small label, its newest rows, then "See all" (opens the pop-up). */
function ListPreview({
  label,
  count,
  seeAll,
  seeAllHref,
  children,
}: {
  label: string;
  count: number;
  seeAll: string;
  seeAllHref: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-6">
      <h3 className={EYEBROW}>
        {label} · {count.toLocaleString()}
      </h3>
      <div className="mt-2 divide-y divide-border">{children}</div>
      {count > PREVIEW && (
        <Link
          to={seeAllHref}
          preventScrollReset
          aria-haspopup="dialog"
          className="inline-flex h-8 items-center text-sm font-medium text-accent hover:underline"
        >
          {seeAll} →
        </Link>
      )}
    </div>
  );
}

/** The search box in the pop-up. Waits until typing pauses, then updates the list. */
function SheetSearch({
  value,
  placeholder,
  onSearch,
}: {
  value: string;
  placeholder: string;
  onSearch: (q: string) => void;
}) {
  const [text, setText] = useState(value);
  // Keep the latest callback in a ref, so a re-render while the list loads
  // doesn't restart the timer and send the same search again.
  const onSearchRef = useRef(onSearch);
  useEffect(() => {
    onSearchRef.current = onSearch;
  });
  const sent = useRef(value);
  useEffect(() => {
    const q = text.trim();
    if (q === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = q;
      onSearchRef.current(q);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <form
      role="search"
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        sent.current = text.trim();
        onSearch(text.trim());
      }}
    >
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 w-full rounded-control border border-border bg-bg px-3 text-sm md:h-8"
      />
    </form>
  );
}

type TopicItem = {
  id: string;
  title: string;
  sectionType: string | null;
  date: string;
  house: string;
  speechCount: number;
};
type BillItem = {
  id: string;
  name: string;
  billNumber: string | null;
  stages: (string | null)[] | null;
  firstSeen: string;
  lastSeen: string;
  speeches: number;
};
type SponsoredItem = {
  id: string;
  name: string;
  billNumber: string | null;
  year: number | null;
  stages: (string | null)[] | null;
  sittings: number | null;
};

function TopicRow({ t, to }: { t: TopicItem; to: string }) {
  return (
    <Row
      to={to}
      title={t.title}
      meta={[t.sectionType, fmt(t.date), t.house]}
      count={t.speechCount}
    />
  );
}

function BillRow({ b, to }: { b: BillItem; to: string }) {
  return (
    <Row
      to={to}
      title={b.name}
      meta={[
        b.billNumber,
        b.stages?.filter(Boolean).join(", "),
        `${fmt(b.firstSeen)}${b.firstSeen !== b.lastSeen ? ` – ${fmt(b.lastSeen)}` : ""}`,
      ]}
      count={b.speeches}
    />
  );
}

function SponsoredRow({ b, to }: { b: SponsoredItem; to: string }) {
  return (
    <Row
      to={to}
      title={b.name}
      meta={[b.billNumber, b.year, b.stages?.filter(Boolean).join(", ")]}
      count={b.sittings ?? 0}
      unit="sittings"
    />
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
        <div className="text-xs text-muted">{count === 1 ? (SINGULAR[unit] ?? unit) : unit}</div>
      </div>
    </div>
  );
}

const SINGULAR: Record<string, string> = { speeches: "speech", sittings: "sitting" };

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
