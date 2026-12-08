import { Link, data, redirect } from "react-router";

import { ActivityGrid } from "~/components/ActivityGrid";
import { MemberAvatar } from "~/components/MemberAvatar";
import { SeatChip } from "~/components/SeatChip";
import { Breadcrumb } from "~/components/ui/Breadcrumb";
import { InfoTooltip } from "~/components/ui/InfoTooltip";
import { Pagination } from "~/components/ui/Pagination";
import { formatMemberName } from "~/lib/member-name";
import { memberSeat } from "~/lib/member-seat";
import { getFromParam } from "~/lib/navigation";
import {
  getHouseSittingCount,
  getMemberActivityByMonth,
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

type Tab = "sponsored" | "bills" | "topics";

export async function loader({ params, request }: Route.LoaderArgs) {
  const routeParam = decodeURIComponent(params.id!);
  const url = new URL(request.url);
  const isUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(routeParam);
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
  ] = await Promise.all([
    getMemberStats(member.id),
    getMemberSponsoredBills(member.id),
    getMemberBillCount(member.id),
    getMemberTopicCount(member.id),
    getMemberActivityByMonth(member.id),
    getMemberTopTopics(member.id, 3),
    getHouseSittingCount(member.house),
    getMemberBills(member.id, tab === "bills" ? page : 1, BILL_LIMIT),
    getMemberTopics(member.id, tab === "topics" ? page : 1, TOPIC_LIMIT),
  ]);

  const today = new Date();
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;

  return {
    member,
    stats,
    sponsored,
    billCount,
    topicCount,
    activity,
    topTopics,
    houseSittings,
    now,
    bills: billRows.slice(0, BILL_LIMIT),
    billsHasMore: billRows.length > BILL_LIMIT,
    topics: topicRows.slice(0, TOPIC_LIMIT),
    topicsHasMore: topicRows.length > TOPIC_LIMIT,
    tab,
    page,
    from,
  };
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
    now,
    bills,
    billsHasMore,
    topics,
    topicsHasMore,
    tab,
    page,
  } = loaderData;

  const positions: string[] = m.positions ?? [];
  const committees: string[] = m.committees ?? [];
  const displayName = formatMemberName(m.name);
  const primaryPosition =
    positions.find((p) => !p.startsWith("A member of the"))?.replace(/^Elected to be /, "") ?? null;
  const seat = memberSeat({ house: m.house, constituency: m.constituency, county: m.county });
  const sittingsAttended = stats?.sittingsAttended ?? 0;

  return (
    <div className="page-frame py-12">
      <Breadcrumb
        className="mb-6"
        trail={[{ label: "Members", to: loaderData.from }]}
        current={displayName}
      />

      {/* Header */}
      <div className="flex gap-6 mb-8">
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

          {/* Seat, place and House on one line; party on its own quiet line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            {seat ? (
              <SeatChip kind={seat.kind} label={seat.label} />
            ) : (
              m.constituency && <span>{m.constituency}</span>
            )}
            <span>{[seat?.place, m.house].filter(Boolean).join(" · ")}</span>
          </div>
          {m.party && <p className="text-sm text-muted mt-1">{m.party}</p>}
          {primaryPosition && <p className="text-sm text-muted mt-1">{primaryPosition}</p>}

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

          {committees.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mt-4">
              <span className="text-xs font-medium uppercase tracking-widest text-muted mr-1">
                Committees
              </span>
              {committees.slice(0, 6).map((c, i) => {
                const clean = committeeName(c);
                return (
                  <Link
                    key={i}
                    to={`/members?committee=${encodeURIComponent(clean.toLowerCase())}&house=${encodeURIComponent(m.house)}`}
                    className="text-xs px-2 py-1 rounded border border-border text-muted transition-colors hover:border-accent"
                  >
                    {clean}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Shows up */}
      {houseSittings > 0 && (
        <div className="mb-6 rounded-lg border border-border p-4">
          <p className="text-base font-medium">
            Spoke in {sittingsAttended.toLocaleString()} of {houseSittings.toLocaleString()}{" "}
            sittings
          </p>
          <p className="text-sm text-muted">Shows up</p>
        </div>
      )}

      {/* Most interested in */}
      {topTopics.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xs font-medium uppercase tracking-widest text-muted">
            Most interested in
          </h2>
          <p className="text-sm text-muted mt-1 mb-2">The topics they spoke on most</p>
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
        </div>
      )}

      {/* Activity over time */}
      <section className="border-t border-border pt-8">
        <h2 className="font-serif text-xl mb-1">Activity in Parliament</h2>
        <p className="text-sm text-muted mb-4">
          Month by month since the current Parliament began in September 2022. Hover a box to see
          what they did.
        </p>
        <ActivityGrid months={activity} now={now} />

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
    </div>
  );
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
    .replace(/^(The Chair(person)?|Vice[- ]Chair(person)?|A member|Member) of the /i, "")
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
