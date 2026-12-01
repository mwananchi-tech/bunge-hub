import { useState } from "react";
import { Form, Link } from "react-router";

import { FilterButton, FilterPanel } from "~/components/FilterPanel";
import { MemberAvatar } from "~/components/MemberAvatar";
import { PageToolbar } from "~/components/PageToolbar";
import { Pagination } from "~/components/Pagination";
import { ParliamentInfo } from "~/components/ParliamentInfo";
import { ButtonLink } from "~/components/ui/Button";
import { formatMemberName } from "~/lib/member-name";
import { fromParam } from "~/lib/navigation";
import {
  type MemberSort,
  type MemberType,
  countMembers,
  getCommitteesByHouse,
  listMembers,
} from "~/lib/queries/members.server";

import type { Route } from "./+types/members._index";

const LIMIT = 36;

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const house = url.searchParams.get("house") ?? undefined;
  const sort = (url.searchParams.get("sort") ?? "name") as MemberSort;
  const q = url.searchParams.get("q") ?? undefined;
  const committee = url.searchParams.get("committee") ?? undefined;
  const memberType = (url.searchParams.get("type") ?? undefined) as MemberType | undefined;
  const page = Number(url.searchParams.get("page") ?? 1);

  const [rows, committees, totalCount] = await Promise.all([
    listMembers({ house, sort, q, committee, memberType, page, limit: LIMIT }),
    getCommitteesByHouse(house),
    countMembers({ house, q, committee, memberType }),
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

const SORT_OPTIONS = [
  { value: "name", label: "A to Z" },
  { value: "most-active", label: "Most active" },
  { value: "least-active", label: "Least active" },
  { value: "most-sponsored", label: "Most bills sponsored" },
];

export default function MembersIndex({ loaderData }: Route.ComponentProps) {
  const {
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
  const activeFilterCount = [house, memberType, committee].filter(Boolean).length;
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="page-frame py-12">
      <div className="mb-8">
        <div className="mb-1 flex items-center gap-1">
          <h1 className="font-serif text-3xl">Members</h1>
          <ParliamentInfo topic="members" />
        </div>
        <p className="text-sm" style={{ color: "var(--color-muted)" }}>
          13th Parliament · 2022 to present ·{" "}
          <span>
            {totalCount.toLocaleString()} member{totalCount !== 1 ? "s" : ""}
          </span>
        </p>
      </div>

      <PageToolbar
        q={q}
        searchPlaceholder="Search by name, party, constituency or county…"
        hiddenParams={{
          ...(house ? { house } : {}),
          ...(memberType ? { type: memberType } : {}),
          ...(committee ? { committee } : {}),
        }}
        filterGroups={[]}
        sort={{ current: sort, options: SORT_OPTIONS, paramName: "sort" }}
        extraActions={
          <>
            <FilterButton
              activeCount={activeFilterCount}
              onClick={() => setShowFilters((v) => !v)}
            />
            <ButtonLink to="/members/map" variant="outlined" className="shrink-0">
              <MapIcon />
              Map view
            </ButtonLink>
          </>
        }
      />

      <FilterPanel
        isOpen={showFilters}
        clearUrl={`?${new URLSearchParams({ sort, ...(q ? { q } : {}) })}`}
        groups={[
          {
            label: "House",
            paramName: "house",
            current: house ?? "",
            options: [
              { value: "", label: "Both" },
              { value: "National Assembly", label: "National Assembly" },
              { value: "Senate", label: "Senate" },
            ],
            preserveParams: {
              sort,
              ...(q ? { q } : {}),
              ...(memberType ? { type: memberType } : {}),
              ...(committee ? { committee } : {}),
            },
          },
          {
            label: "Type",
            paramName: "type",
            current: memberType ?? "",
            options: [
              { value: "", label: "All" },
              { value: "elected", label: "Elected" },
              { value: "nominated", label: "Nominated" },
              { value: "woman-rep", label: "Woman Rep (NA)" },
            ],
            preserveParams: {
              sort,
              ...(q ? { q } : {}),
              ...(house ? { house } : {}),
              ...(committee ? { committee } : {}),
            },
          },
        ]}
        extra={
          committees.length > 0 ? (
            <div>
              <div
                className="text-xs font-medium uppercase tracking-widest mb-2"
                style={{ color: "var(--color-muted)" }}
              >
                Committee
              </div>
              <Form method="get">
                {house && <input type="hidden" name="house" value={house} />}
                {sort !== "name" && <input type="hidden" name="sort" value={sort} />}
                {q && <input type="hidden" name="q" value={q} />}
                {memberType && <input type="hidden" name="type" value={memberType} />}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    name="committee"
                    value={committee ?? ""}
                    onChange={(e) => e.currentTarget.form?.requestSubmit()}
                    className="flex-1 min-w-0 w-full sm:w-auto sm:max-w-sm px-3 py-1.5 text-sm rounded-control cursor-pointer"
                    style={{
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-bg)",
                      color: "var(--color-text)",
                    }}
                  >
                    <option value="">All committees</option>
                    {committees.map((c: any) => (
                      <option key={c.name} value={c.name}>
                        {c.name.charAt(0).toUpperCase() + c.name.slice(1)} ({c.members})
                      </option>
                    ))}
                  </select>
                  {committee && (
                    <Link
                      to={`?${new URLSearchParams({ ...(house ? { house } : {}), sort, ...(q ? { q } : {}), ...(memberType ? { type: memberType } : {}) })}`}
                      className="text-xs px-2 py-1.5 rounded"
                      style={{
                        border: "1px solid var(--color-border)",
                        color: "var(--color-muted)",
                      }}
                    >
                      Clear
                    </Link>
                  )}
                </div>
              </Form>
            </div>
          ) : null
        }
      />

      {members.length === 0 ? (
        <p style={{ color: "var(--color-muted)" }}>No members found.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {members.map((m: any) => {
            const displayName = formatMemberName(m.name);
            return (
              <Link
                key={m.id}
                to={`/members/${m.id}${fromParam("/members", searchStr)}`}
                className="flex items-center gap-3 p-4 rounded-lg border transition-all"
                style={{ borderColor: "var(--color-border)", backgroundColor: "var(--color-bg)" }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = "var(--color-surface)";
                  e.currentTarget.style.borderColor = "var(--color-accent)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = "var(--color-bg)";
                  e.currentTarget.style.borderColor = "var(--color-border)";
                }}
              >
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
                  <div className="text-xs mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate" style={{ color: "var(--color-muted)" }}>
                      {m.party ?? m.house}
                    </span>
                    {(sort === "most-active" || sort === "least-active") && (
                      <span
                        className="shrink-0 tabular-nums"
                        style={{ color: "var(--color-muted)" }}
                      >
                        {Number(m.totalSpeeches).toLocaleString()} sp.
                      </span>
                    )}
                    {sort === "most-sponsored" && (
                      <span
                        className="shrink-0 tabular-nums"
                        style={{ color: "var(--color-muted)" }}
                      >
                        {Number(m.billsSponsored)} bills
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
