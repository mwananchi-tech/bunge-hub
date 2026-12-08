import { useEffect, useState } from "react";
import { Form, Link, useFetcher, useNavigate } from "react-router";

import { MapInvite } from "~/components/MapInvite";
import { MemberActivity, RankMenu } from "~/components/MemberActivity";
import { MemberAvatar } from "~/components/MemberAvatar";
import { ParliamentInfo } from "~/components/ParliamentInfo";
import { SeatChip } from "~/components/SeatChip";
import { ButtonLink } from "~/components/ui/Button";
import {
  AppliedChip,
  FilterSheet,
  type FilterSheetGroup,
  type FilterValues,
  FiltersButton,
} from "~/components/ui/FilterSheet";
import { Pagination } from "~/components/ui/Pagination";
import { StatTile } from "~/components/ui/StatTile";
import { formatMemberName } from "~/lib/member-name";
import { memberSeat } from "~/lib/member-seat";
import { fromParam } from "~/lib/navigation";
import { countCommittees } from "~/lib/queries/committees.server";
import {
  type MemberSort,
  type MemberType,
  countMembers,
  getCommitteesByHouse,
  getMemberActivity,
  listMembers,
} from "~/lib/queries/members.server";

import type { Route } from "./+types/members._index";

const CONSTITUENCIES = 290;
const COUNTIES = 47;

const LIMIT = 36;

/** How the list can be ordered. This is the ranking button above the list,
 *  not a Filters group: Filters narrow the list, the button orders it. */
const LIST_ORDERS: { id: MemberSort; label: string; note: string }[] = [
  { id: "name", label: "A to Z", note: "A to Z" },
  { id: "most-active", label: "Most active", note: "most speeches first" },
  { id: "least-active", label: "Least active", note: "fewest speeches first" },
  { id: "most-sponsored", label: "Bills sponsored", note: "most bills sponsored first" },
];

/** Any of these in the URL means the visitor is searching, filtering or
 *  paging, so the page shows just the member cards. Without them it is the
 *  landing view: the numbers, Member activity and the map card come first.
 *  `view=list` is the plain list, kept when every filter is cleared. */
const LIST_PARAMS = ["q", "house", "sort", "committee", "type", "page", "view"];

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const landing = !LIST_PARAMS.some((key) => url.searchParams.has(key));
  const [list, activity, committeeCount] = await Promise.all([
    loadList(url),
    landing ? getMemberActivity() : null,
    landing ? countCommittees() : 0,
  ]);
  return { ...list, activity, committeeCount };
}

async function loadList(url: URL) {
  const house = url.searchParams.get("house") ?? undefined;
  const sort = (url.searchParams.get("sort") ?? "name") as MemberSort;
  const q = url.searchParams.get("q") ?? undefined;
  const committee = url.searchParams.get("committee") ?? undefined;
  const memberType = (url.searchParams.get("type") ?? undefined) as MemberType | undefined;
  const page = Number(url.searchParams.get("page") ?? 1);

  const [rows, committees, totalCount] = await Promise.all([
    listMembers({ house, sort, q, committee, memberType, page, limit: LIMIT }),
    getCommitteesByHouse(house),
    countMembers({ house, q, committee, memberType, sort }),
  ]);

  const hasMore = rows.length > LIMIT;
  return {
    members: rows.slice(0, LIMIT),
    house,
    sort,
    q,
    committee,
    memberType,
    page,
    hasMore,
    totalCount,
    committees,
    searchStr: url.searchParams.toString(),
  };
}

export function meta() {
  const description =
    "Browse all Members of Parliament in Kenya's 13th Parliament. Filter by house, party, constituency, or committee and see speech and bill activity.";
  return [
    { title: "Members | Bunge Hub" },
    { name: "description", content: description },
    { property: "og:title", content: "Members | Bunge Hub" },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: "https://bunge-hub.mwananchi.tech/members" },
  ];
}

export default function MembersIndex({ loaderData }: Route.ComponentProps) {
  const {
    activity,
    committeeCount,
    members,
    house,
    sort,
    q,
    committee,
    memberType,
    page,
    hasMore,
    totalCount,
    committees,
    searchStr,
  } = loaderData;
  const [sheetOpen, setSheetOpen] = useState(false);
  const order = LIST_ORDERS.find((o) => o.id === sort) ?? LIST_ORDERS[0];
  const ranked = order.id !== "name";
  const navigate = useNavigate();
  // sort rides along with the filters so it survives filtering and search,
  // but it has no group in the sheet: the ranking button above the list sets it.
  const applied: FilterValues = {
    sort,
    house: house ?? "",
    type: memberType ?? "",
    committee: committee ?? "",
  };
  const [draft, setDraft] = useState<FilterValues>(applied);

  // While the sheet is open, ask the server how many members the draft would show
  const preview = useFetcher<typeof loader>();
  const draftKey = toParams(draft, q).toString();
  useEffect(() => {
    if (sheetOpen) preview.load(`/members?index&${draftKey}`);
    // preview.load is stable enough here; re-run only when the draft changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen, draftKey]);

  const previewList = preview.data && preview.state === "idle" ? preview.data : undefined;
  const draftCommittees = previewList ? previewList.committees : committees;
  const draftCount = previewList?.totalCount;

  const groups: FilterSheetGroup[] = [
    {
      key: "house",
      label: "House",
      defaultValue: "",
      options: [
        { value: "", label: "Both" },
        { value: "National Assembly", label: "National Assembly" },
        { value: "Senate", label: "Senate" },
      ],
    },
    {
      key: "type",
      label: "Type",
      defaultValue: "",
      options: [
        { value: "", label: "All" },
        { value: "elected", label: "Elected" },
        { value: "nominated", label: "Nominated" },
        { value: "woman-rep", label: "Woman Rep (NA)" },
      ],
    },
    {
      key: "committee",
      label: "Committee",
      defaultValue: "",
      collapseAfter: 7,
      pluralLabel: "committees",
      options: [
        { value: "", label: "All" },
        ...draftCommittees.map((c: any) => ({
          value: c.name,
          label: c.name.charAt(0).toUpperCase() + c.name.slice(1),
        })),
      ],
    },
  ];

  // Filters that are on (anything that is not the default), shown as removable chips
  const activeChips = groups.flatMap((g) => {
    const value = applied[g.key];
    if (value === g.defaultValue) return [];
    const label =
      g.options.find((o) => o.value === value)?.label ??
      value.charAt(0).toUpperCase() + value.slice(1);
    return [{ key: g.key, label }];
  });

  function openSheet() {
    setDraft(applied);
    setSheetOpen(true);
  }

  return (
    <div className="page-frame py-12">
      <div className="mb-8">
        <div className="mb-1 flex items-center gap-1">
          <h1 className="font-serif text-3xl">Members</h1>
          <ParliamentInfo topic="members" />
        </div>
        <p className="text-sm text-muted">
          13th Parliament · 2022 to present · {totalCount.toLocaleString()} member
          {totalCount !== 1 ? "s" : ""}
        </p>
      </div>

      {/* Search, Filters and Map. From sm up this row shares the stat tiles'
          10 columns and 16px gaps: search spans four tiles, Filters and Map
          split the fifth. Phones get search and Filters only; the map card
          below is their way to the map. */}
      <div className="flex gap-2 sm:grid sm:grid-cols-10 sm:gap-4">
        <Form method="get" role="search" className="min-w-0 flex-1 sm:col-span-8">
          {[...toParams(applied, undefined)].map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search by name, party, constituency or county"
            aria-label="Search members"
            className="h-11 md:h-8 w-full rounded-control border border-border bg-surface px-4 md:px-3 text-sm text-text"
          />
        </Form>
        <FiltersButton
          count={activeChips.length}
          onClick={openSheet}
          className="sm:justify-center"
        />
        <ButtonLink
          to="/members/map"
          variant="outlined"
          className="hidden! justify-center sm:inline-flex! sm:h-11! md:h-8!"
        >
          <MapIcon />
          Map
        </ButtonLink>
      </div>

      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {activeChips.map((chip) => {
            const group = groups.find((g) => g.key === chip.key)!;
            return (
              <AppliedChip
                key={chip.key}
                label={chip.label}
                onRemove={() =>
                  navigate(`?${toParams({ ...applied, [chip.key]: group.defaultValue }, q)}`)
                }
              />
            );
          })}
        </div>
      )}

      {activity ? (
        <>
          {/* Five tiles across from sm up. On phones they sit two across, and the
              fifth (Counties) runs the full width. */}
          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-4">
            <StatTile
              value={activity.counts.mps}
              label="MPs"
              to="/members?house=National+Assembly"
            />
            <StatTile
              value={activity.counts.senators}
              label="Senators"
              to="/members?house=Senate"
            />
            <StatTile value={committeeCount} label="Committees" to="/committees" />
            <StatTile value={CONSTITUENCIES} label="Constituencies" to="/members/map" />
            <StatTile
              value={COUNTIES}
              label="Counties"
              to="/members/map"
              className="col-span-2 sm:col-span-1"
            />
          </div>
          <MemberActivity activity={activity} />
          <MapInvite />
          <div className="mt-10 mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-xs font-medium uppercase tracking-widest text-muted">
              All members
            </h2>
            <span className="text-xs text-muted">A to Z</span>
          </div>
        </>
      ) : (
        <div className="mt-8 mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xs font-medium uppercase tracking-widest text-muted">
              {house === "National Assembly" ? "MPs" : house === "Senate" ? "Senators" : "Members"}
            </h2>
            <p className="mt-1 text-xs text-muted">{order.note}</p>
          </div>
          <RankMenu
            options={LIST_ORDERS}
            value={order.id}
            onChange={(next) => navigate(`?${toParams({ ...applied, sort: next }, q)}`)}
          />
        </div>
      )}

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        groups={groups}
        draft={draft}
        onChange={setDraft}
        onApply={() => {
          setSheetOpen(false);
          navigate(`?${toParams(draft, q)}`);
        }}
        applyLabel={
          draftCount === undefined
            ? "Show members"
            : `Show ${draftCount.toLocaleString()} member${draftCount !== 1 ? "s" : ""}`
        }
      />

      {members.length === 0 ? (
        <p style={{ color: "var(--color-muted)" }}>No members found.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {members.map((m: any, i: number) => {
            const displayName = formatMemberName(m.name);
            // Place in the whole ranked list, so page 2 carries on from 36
            const rank = (page - 1) * LIMIT + i + 1;
            const seat = memberSeat(m);
            return (
              <Link
                key={m.id}
                to={`/members/${m.id}${fromParam("/members", searchStr)}`}
                className="flex items-center gap-3 p-4 rounded-lg border border-border bg-bg transition-all hover:border-accent hover:bg-surface"
              >
                {ranked && (
                  <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted">
                    {rank}
                  </span>
                )}
                <MemberAvatar
                  name={displayName}
                  src={m.photoUrl}
                  className={`w-11 h-11 rounded-full object-cover shrink-0${
                    m.standingEnd === "deceased" ? " grayscale" : ""
                  }`}
                  style={{ border: "1px solid var(--color-border)" }}
                  fallbackStyle={{ fontSize: "1.1rem" }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-sm truncate">{displayName}</span>
                    {speakerBadge(m.role, m.constituency)}
                    {m.standingEnd && (
                      <Badge label={m.standingEnd === "deceased" ? "Deceased" : "Former"} muted />
                    )}
                  </div>
                  {seat && (
                    <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs">
                      <SeatChip kind={seat.kind} label={seat.label} />
                      {seat.place && <span className="truncate text-text">{seat.place}</span>}
                    </div>
                  )}
                  <div className="text-xs mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate" style={{ color: "var(--color-muted)" }}>
                      {m.party ?? m.house}
                    </span>
                    {(sort === "most-active" || sort === "least-active") && (
                      <span
                        className="shrink-0 tabular-nums"
                        style={{ color: "var(--color-muted)" }}
                      >
                        {Number(m.totalSpeeches).toLocaleString()} speech
                        {Number(m.totalSpeeches) === 1 ? "" : "es"}
                      </span>
                    )}
                    {sort === "most-sponsored" && (
                      <span
                        className="shrink-0 tabular-nums"
                        style={{ color: "var(--color-muted)" }}
                      >
                        {Number(m.billsSponsored)} bill{Number(m.billsSponsored) === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <Pagination page={page} hasMore={hasMore} searchStr={searchStr} />
    </div>
  );
}

function speakerBadge(role: string | null, constituency: string | null) {
  const text = `${role ?? ""} ${constituency ?? ""}`.toLowerCase();
  if (text.includes("deputy speaker")) return <Badge label="Deputy Speaker" />;
  if (text.includes("speaker")) return <Badge label="Speaker" />;
  return null;
}

function MapIcon() {
  return (
    <svg
      className="w-3.5 h-3.5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14"
      />
    </svg>
  );
}

function Badge({ label, muted = false }: { label: string; muted?: boolean }) {
  return (
    <span
      className="shrink-0 px-1.5 py-0.5 rounded font-medium"
      style={{
        backgroundColor: muted ? "var(--color-surface)" : "var(--color-accent)",
        color: muted ? "var(--color-muted)" : "white",
        border: muted ? "1px solid var(--color-border)" : "none",
        fontSize: "10px",
      }}
    >
      {label}
    </span>
  );
}

/** URL params for a set of filters, leaving out defaults so links stay short.
 *  `view=list` is always set so clearing every filter stays on the list
 *  instead of falling back to the map. */
function toParams(values: FilterValues, q: string | undefined) {
  const p = new URLSearchParams({ view: "list" });
  if (values.sort && values.sort !== "name") p.set("sort", values.sort);
  if (values.house) p.set("house", values.house);
  if (q) p.set("q", q);
  if (values.committee) p.set("committee", values.committee);
  if (values.type) p.set("type", values.type);
  return p;
}
