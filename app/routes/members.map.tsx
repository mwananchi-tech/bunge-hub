import { useMemo, useState } from "react";
import { Link } from "react-router";

import { type CountyOutline, countyOutlines } from "kenya-regions/outlines";

import { MemberAvatar } from "~/components/MemberAvatar";
import { formatMemberName } from "~/lib/member-name";
import { type MapMember, listMembersWithCounty } from "~/lib/queries/members.server";

import type { Route } from "./+types/members.map";

/* --- Static map geometry --------------------------------------------------- */

/** Normalise a county name for joining outline features to member rows:
 *  "Elgeyo-Marakwet" and "Elgeyo Marakwet" must land on the same key. */
const countyKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

type Point = [number, number];

/** Rings in the coarse outlines can arrive as [lng, lat] pairs or as flat
 *  [lng, lat, lng, lat…] number runs, depending on how the module was
 *  bundled. Normalise to pairs once so the rest only ever sees one shape. */
function ringPoints(ring: unknown): Point[] {
  if (!Array.isArray(ring) || ring.length === 0) return [];
  if (typeof ring[0] === "number") {
    const numbers = ring as number[];
    const pairs: Point[] = [];
    for (let i = 0; i + 1 < numbers.length; i += 2) {
      pairs.push([numbers[i], numbers[i + 1]]);
    }
    return pairs;
  }
  return ring as Point[];
}

function polygonsOf(geometry: CountyOutline["geometry"]): Point[][][] {
  // Polygon coordinates are the rings; MultiPolygon coordinates are
  // polygons of rings.
  const raw = (
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates
  ) as unknown[][];
  return raw
    .map((polygon) => (Array.isArray(polygon) ? polygon.map(ringPoints) : []))
    .filter((polygon) => polygon.length > 0);
}

let minLng = Infinity;
let maxLng = -Infinity;
let minLat = Infinity;
let maxLat = -Infinity;
for (const feature of countyOutlines.features) {
  for (const polygon of polygonsOf(feature.geometry)) {
    for (const ring of polygon) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }
}

// Kenya sits on the equator, so a linear projection to SVG coordinates
// keeps the counties recognisable without a mapping library.
const MAP_WIDTH = 760;
const MAP_SCALE = MAP_WIDTH / (maxLng - minLng);
const MAP_HEIGHT = Math.round((maxLat - minLat) * MAP_SCALE);

function ringPath(ring: Point[]): string {
  let d = "";
  ring.forEach(([lng, lat], i) => {
    const x = ((lng - minLng) * MAP_SCALE).toFixed(1);
    const y = ((maxLat - lat) * MAP_SCALE).toFixed(1);
    d += `${i === 0 ? "M" : "L"}${x} ${y}`;
  });
  return `${d} Z`;
}

/** County key → canonical name + SVG path (rings joined per polygon). */
const COUNTY_PATHS = new Map<string, { name: string; path: string }>(
  countyOutlines.features.map((feature) => [
    countyKey(feature.properties.name),
    {
      name: feature.properties.name,
      path: polygonsOf(feature.geometry)
        .map((polygon) => polygon.map(ringPath).join(" "))
        .join(" "),
    },
  ])
);

/* --- Helpers --------------------------------------------------------------- */

/** "MP for Embakasi Central constituency" / "Majority Leader · MNA for Kikuyu"
 *  → "Embakasi Central" / "Kikuyu". Anything that is not a constituency MP
 *  (senators, women reps, members without a constituency string) → null. */
function mpConstituency(m: MapMember): string | null {
  const raw = m.constituency;
  if (!raw || m.house === "Senate" || /woman rep/i.test(raw)) return null;
  const place = raw
    .replace(/^.*·\s*/, "")
    .replace(/^M(?:P|NA) for /i, "")
    .replace(/ constituency$/i, "")
    .trim();
  return place || null;
}

function mpSubtitle(m: MapMember): string {
  const place = mpConstituency(m);
  const parts = [place, m.party];
  if (!place) parts.push(m.house);
  return parts.filter(Boolean).join(" · ") || m.house;
}

const isWomanRep = (m: MapMember) => /woman rep/i.test(m.constituency ?? "");

/* --- Route ------------------------------------------------------------------ */

export async function loader() {
  const members = await listMembersWithCounty();
  return { members };
}

export function meta() {
  const description =
    "Kenya's 47 counties and 290 constituencies on one map. Select a county or constituency to see its MP, senator and woman representative.";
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
  const [selected, setSelected] = useState<string | null>(null);
  const [focusConstituency, setFocusConstituency] = useState<string | null>(null);

  const byCounty = useMemo(() => {
    const groups = new Map<string, MapMember[]>();
    for (const member of loaderData.members) {
      const key = countyKey(member.county);
      const group = groups.get(key);
      if (group) group.push(member);
      else groups.set(key, [member]);
    }
    return groups;
  }, [loaderData.members]);

  const totalConstituencies = useMemo(() => {
    const names = new Set<string>();
    for (const m of loaderData.members) {
      const place = mpConstituency(m);
      if (place) names.add(place);
    }
    return names.size;
  }, [loaderData.members]);

  const county = selected ? COUNTY_PATHS.get(selected) : undefined;
  const countyMembers = useMemo(
    () => (selected ? (byCounty.get(selected) ?? []) : []),
    [byCounty, selected]
  );
  const senators = useMemo(
    () => countyMembers.filter((m) => m.house === "Senate"),
    [countyMembers]
  );
  const womenReps = useMemo(() => countyMembers.filter(isWomanRep), [countyMembers]);
  const mps = useMemo(
    () => countyMembers.filter((m) => m.house !== "Senate" && !isWomanRep(m)),
    [countyMembers]
  );

  const constituencies = useMemo(() => {
    const names = new Set<string>();
    for (const m of mps) {
      const place = mpConstituency(m);
      if (place) names.add(place);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [mps]);

  const visibleMps = focusConstituency
    ? mps.filter((m) => mpConstituency(m) === focusConstituency)
    : mps;

  const toggleCounty = (key: string) => {
    setSelected((current) => (current === key ? null : key));
    setFocusConstituency(null);
  };

  return (
    <div className="page-frame py-8 sm:py-12">
      <div className="mb-6">
        <h1 className="font-serif text-3xl sm:text-4xl">Counties &amp; constituencies</h1>
        <p className="mt-1 text-muted">
          Pick a county on the map to see who represents it in the 13th Parliament.
        </p>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        {/* Map */}
        <div className="rounded-control border border-border bg-bg p-3 sm:p-4 lg:flex-1">
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label="Counties of Kenya"
          >
            {countyOutlines.features.map((feature) => {
              const key = countyKey(feature.properties.name);
              const entry = COUNTY_PATHS.get(key)!;
              const state = key === selected ? "selected" : selected ? "dimmed" : undefined;
              return (
                <path
                  key={key}
                  d={entry.path}
                  fillRule="evenodd"
                  data-state={state}
                  className="county-path"
                  role="button"
                  tabIndex={0}
                  aria-label={`${entry.name} County`}
                  onClick={() => toggleCounty(key)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggleCounty(key);
                    }
                  }}
                >
                  <title>{`${entry.name} County`}</title>
                </path>
              );
            })}
          </svg>
        </div>

        {/* Members panel */}
        <aside className="w-full shrink-0 lg:w-96">
          {county ? (
            <div className="rounded-control border border-border bg-bg p-4">
              <h2 className="font-serif text-2xl">{county.name} County</h2>
              <p className="mb-3 text-sm text-muted">
                {countyMembers.length} represent{countyMembers.length === 1 ? "ative" : "atives"}
                {constituencies.length > 0 &&
                  ` · ${constituencies.length} constituenc${constituencies.length === 1 ? "y" : "ies"}`}
              </p>

              {countyMembers.length === 0 && (
                <p className="text-sm text-muted">
                  No representatives recorded for this county yet.
                </p>
              )}

              {senators.length > 0 && (
                <section>
                  <SectionLabel>Senate</SectionLabel>
                  {senators.map((m) => (
                    <MemberRow key={m.id} m={m} subtitle={m.party ?? m.house} />
                  ))}
                </section>
              )}

              {womenReps.length > 0 && (
                <section>
                  <SectionLabel>Woman Representative</SectionLabel>
                  {womenReps.map((m) => (
                    <MemberRow key={m.id} m={m} subtitle={m.party ?? m.house} />
                  ))}
                </section>
              )}

              {mps.length > 0 && (
                <section>
                  <SectionLabel>National Assembly</SectionLabel>
                  {constituencies.length > 1 && (
                    <div className="mb-2 mt-1 flex flex-wrap gap-1.5">
                      <Chip active={!focusConstituency} onClick={() => setFocusConstituency(null)}>
                        All
                      </Chip>
                      {constituencies.map((name) => (
                        <Chip
                          key={name}
                          active={focusConstituency === name}
                          onClick={() =>
                            setFocusConstituency(focusConstituency === name ? null : name)
                          }
                        >
                          {name}
                        </Chip>
                      ))}
                    </div>
                  )}
                  {visibleMps.map((m) => (
                    <MemberRow key={m.id} m={m} subtitle={mpSubtitle(m)} />
                  ))}
                </section>
              )}
            </div>
          ) : (
            <div className="rounded-control border border-border bg-bg p-4">
              <h2 className="font-serif text-2xl">Who represents you?</h2>
              <p className="mt-1 text-sm text-muted">
                Select a county to see its MP, senator and woman representative.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <div className="rounded-control border border-border bg-surface p-3 text-center">
                  <span className="block font-serif text-2xl leading-none">{byCounty.size}</span>
                  <span className="mt-1 block text-xs text-muted">counties represented</span>
                </div>
                <div className="rounded-control border border-border bg-surface p-3 text-center">
                  <span className="block font-serif text-2xl leading-none">
                    {totalConstituencies}
                  </span>
                  <span className="mt-1 block text-xs text-muted">constituencies matched</span>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/* --- Small pieces ------------------------------------------------------------ */

function SectionLabel({ children }: { children: string }) {
  return (
    <h3 className="mb-1 mt-4 text-xs font-medium tracking-wide uppercase text-muted first:mt-0">
      {children}
    </h3>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs transition-colors ${
        active
          ? "border-accent bg-accent-subtle text-text"
          : "border-border text-muted hover:border-muted"
      }`}
    >
      {children}
    </button>
  );
}

function MemberRow({ m, subtitle }: { m: MapMember; subtitle: string }) {
  return (
    <Link
      to={`/members/${m.id}`}
      className="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0 hover:underline"
    >
      <MemberAvatar
        name={formatMemberName(m.name)}
        src={m.photoUrl}
        className="h-10 w-10 shrink-0 rounded-full border border-border object-cover object-top"
        fallbackClassName="font-serif text-xs"
      />
      <div className="min-w-0">
        <span className="block truncate font-medium">{formatMemberName(m.name)}</span>
        <span className="block truncate text-sm text-muted">{subtitle}</span>
      </div>
    </Link>
  );
}
