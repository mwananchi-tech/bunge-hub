import { type CSSProperties, type MouseEvent, type ReactNode, useMemo, useState } from "react";
import { Link } from "react-router";

import { type CountyOutline, countyOutlines } from "kenya-regions/outlines";

import { InfoTooltip } from "~/components/InfoTooltip";
import { MemberAvatar } from "~/components/MemberAvatar";
import { formatMemberName } from "~/lib/member-name";
import { type MapMember, listMembersWithCounty } from "~/lib/queries/members.server";

import type { Route } from "./+types/members.map";

/* --- Static map geometry --------------------------------------------------- */

/** Normalise a county name for joining outline features to member rows:
 *  "Elgeyo-Marakwet" and "Elgeyo Marakwet" must land on the same key. */
const countyKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** mzalendo records a Diaspora senate seat as a county; it has no polygon, so
 *  it gets a clickable square beside the map instead of one on it. */
const DIASPORA_KEY = countyKey("Diaspora");

/* Panel sections show this many rows before folding the rest behind a
 * "Show all" toggle, so a long list never stretches the map column. */
const ROWS_PER_SECTION = 8;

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
 *  (senators, women reps, nominated members, members without a constituency
 *  string) → null. */
function mpConstituency(m: MapMember): string | null {
  const raw = m.constituency;
  if (!raw || m.house === "Senate" || /woman rep/i.test(raw) || /^nominated/i.test(raw)) {
    return null;
  }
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
  const [hover, setHover] = useState<{ name: string; x: number; y: number } | null>(null);
  const [showContributions, setShowContributions] = useState(false);
  const [showNominated, setShowNominated] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

  const byCounty = useMemo(() => {
    const groups = new Map<string, MapMember[]>();
    for (const member of loaderData.members) {
      if (!member.county) continue;
      const key = countyKey(member.county);
      const group = groups.get(key);
      if (group) group.push(member);
      else groups.set(key, [member]);
    }
    return groups;
  }, [loaderData.members]);

  /* Nominated members hold no county; they surface behind the Nominated
   * toggle rather than inside any county's panel. */
  const nominatedMembers = useMemo(
    () => loaderData.members.filter((m) => !m.county && /^nominated/i.test(m.constituency ?? "")),
    [loaderData.members]
  );

  const totalConstituencies = useMemo(() => {
    const names = new Set<string>();
    for (const m of loaderData.members) {
      const place = mpConstituency(m);
      if (place) names.add(place);
    }
    return names.size;
  }, [loaderData.members]);

  const county = selected ? COUNTY_PATHS.get(selected) : undefined;
  /* The Diaspora seat carries a county value with no polygon; the panel
   * titles it without the "County" suffix. */
  const selectedTitle = county
    ? `${county.name} County`
    : selected === DIASPORA_KEY
      ? "Diaspora"
      : null;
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

  /* County-level contribution totals for the choropleth: bills + topics
   *  engaged in by the county's members, summed from the same per-member
   *  counts shown in the panel. */
  const countyContributions = useMemo(() => {
    const totals = new Map<string, number>();
    for (const [key, members] of byCounty) {
      if (key === DIASPORA_KEY) continue;
      totals.set(
        key,
        members.reduce((sum, m) => sum + m.billsCount + m.topicsCount, 0)
      );
    }
    return totals;
  }, [byCounty]);
  const maxCountyContributions = Math.max(...countyContributions.values(), 1);

  const countyBills = countyMembers.reduce((sum, m) => sum + m.billsCount, 0);
  const countyTopics = countyMembers.reduce((sum, m) => sum + m.topicsCount, 0);

  const toggleCounty = (key: string) => {
    setSelected((current) => (current === key ? null : key));
    setFocusConstituency(null);
    setExpandedSections(new Set());
  };

  const toggleSection = (id: string) =>
    setExpandedSections((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const sectionRows = (id: string, rows: MapMember[]) =>
    expandedSections.has(id) ? rows : rows.slice(0, ROWS_PER_SECTION);

  /* A cursor-following tooltip naming the county under the pointer. */
  const handleMapMouseMove = (event: MouseEvent<SVGSVGElement>) => {
    const path = event.target instanceof Element ? event.target.closest(".county-path") : null;
    if (!path) {
      setHover(null);
      return;
    }
    const name = path.getAttribute("aria-label");
    if (!name) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setHover({ name, x: event.clientX - rect.left, y: event.clientY - rect.top });
  };

  return (
    <div className="page-frame page-frame--wide py-8 sm:py-12">
      <div className="mb-6">
        <h1 className="font-serif text-3xl sm:text-4xl">Counties &amp; constituencies</h1>
        <p className="mt-1 text-muted">
          Pick a county on the map to see who represents it in the 13th Parliament.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Chip active={showContributions} onClick={() => setShowContributions((v) => !v)}>
          Contributions
        </Chip>
        <span className="text-xs text-muted">
          Shade counties by their members&rsquo; bills and topics; the panel shows each
          member&rsquo;s count.
        </span>
        <Chip active={showNominated} onClick={() => setShowNominated((v) => !v)}>
          Nominated
        </Chip>
        <span className="text-xs text-muted">List members seated on party lists.</span>
        {/* Small screens: the map's tap targets are tiny, so offer the county
            list as a dropdown alongside it. */}
        <select
          value={selected ?? ""}
          onChange={(event) => {
            setSelected(event.target.value || null);
            setFocusConstituency(null);
            setExpandedSections(new Set());
          }}
          className="w-full rounded-control border border-border bg-surface p-2 text-sm text-text lg:hidden"
          aria-label="Select a county"
        >
          <option value="">Select a county…</option>
          {countyOutlines.features.map((feature) => {
            const key = countyKey(feature.properties.name);
            return (
              <option key={key} value={key}>
                {feature.properties.name} County
              </option>
            );
          })}
        </select>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        {/* Map */}
        <div className="rounded-control border border-border bg-bg p-3 sm:p-4 lg:flex-1">
          <div className="relative">
            <svg
              viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
              style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}
              className="block max-h-[60dvh] w-full select-none sm:max-h-[75dvh] lg:max-h-[calc(100vh-18rem)]"
              role="img"
              aria-label="Counties of Kenya"
              onMouseMove={handleMapMouseMove}
              onMouseLeave={() => setHover(null)}
            >
              {countyOutlines.features.map((feature) => {
                const key = countyKey(feature.properties.name);
                const entry = COUNTY_PATHS.get(key)!;
                const isSelected = key === selected;
                // With contributions on, shading is the primary encoding and
                // the selected county pops against it; otherwise an existing
                // selection dims the rest.
                const state = showContributions
                  ? isSelected
                    ? "selected"
                    : undefined
                  : isSelected
                    ? "selected"
                    : selected
                      ? "dimmed"
                      : undefined;
                const shade =
                  showContributions && !isSelected
                    ? `${Math.max(
                        6,
                        Math.round(
                          ((countyContributions.get(key) ?? 0) / maxCountyContributions) * 100
                        )
                      )}%`
                    : null;
                return (
                  <path
                    key={key}
                    d={entry.path}
                    fillRule="evenodd"
                    data-state={state}
                    data-shaded={shade ? "1" : undefined}
                    style={shade ? ({ "--fill-pct": shade } as CSSProperties) : undefined}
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
                  />
                );
              })}
            </svg>
            {hover && (
              <span
                className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-control px-2 py-0.5 text-xs font-medium whitespace-nowrap"
                style={{
                  left: hover.x,
                  top: hover.y - 16,
                  backgroundColor: "var(--color-text)",
                  color: "var(--color-bg)",
                }}
              >
                {hover.name}
              </span>
            )}
          </div>
          {byCounty.has(DIASPORA_KEY) && (
            <button
              type="button"
              onClick={() => toggleCounty(DIASPORA_KEY)}
              className={`mt-2 flex cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1 text-xs transition-colors ${
                selected === DIASPORA_KEY
                  ? "border-accent bg-accent text-accent-contrast"
                  : "border-border bg-surface text-muted hover:border-muted"
              }`}
              aria-pressed={selected === DIASPORA_KEY}
            >
              <span
                className="inline-block h-3 w-3 rounded-[2px]"
                style={{ backgroundColor: "currentColor", opacity: 0.6 }}
              />
              Diaspora seat
            </button>
          )}
        </div>

        {/* Members panel */}
        <aside className="w-full shrink-0 lg:max-h-[calc(100vh-18rem)] lg:overflow-x-hidden lg:overflow-y-auto lg:w-96">
          {selectedTitle ? (
            <div className="rounded-control border border-border bg-bg p-4">
              <h2 className="font-serif text-2xl">{selectedTitle}</h2>
              <p className="mb-3 text-sm text-muted">
                {countyMembers.length} represent{countyMembers.length === 1 ? "ative" : "atives"}
                {constituencies.length > 0 &&
                  ` · ${constituencies.length} constituenc${constituencies.length === 1 ? "y" : "ies"}`}
                {showContributions &&
                  ` · ${countyBills.toLocaleString()} bills · ${countyTopics.toLocaleString()} topics`}
              </p>

              {countyMembers.length === 0 && (
                <p className="text-sm text-muted">
                  No representatives recorded for this county yet.
                </p>
              )}

              {senators.length > 0 && (
                <section>
                  <SectionLabel>Senate</SectionLabel>
                  {sectionRows("senate", senators).map((m) => (
                    <MemberRow
                      key={m.id}
                      m={m}
                      subtitle={m.party ?? m.house}
                      trailing={contributionsFor(m, showContributions)}
                    />
                  ))}
                  <MoreLess
                    count={senators.length}
                    expanded={expandedSections.has("senate")}
                    onClick={() => toggleSection("senate")}
                  />
                </section>
              )}

              {womenReps.length > 0 && (
                <section>
                  <SectionLabel>Woman Representative</SectionLabel>
                  {sectionRows("women-reps", womenReps).map((m) => (
                    <MemberRow
                      key={m.id}
                      m={m}
                      subtitle={m.party ?? m.house}
                      trailing={contributionsFor(m, showContributions)}
                    />
                  ))}
                  <MoreLess
                    count={womenReps.length}
                    expanded={expandedSections.has("women-reps")}
                    onClick={() => toggleSection("women-reps")}
                  />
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
                  {sectionRows("mps", visibleMps).map((m) => (
                    <MemberRow
                      key={m.id}
                      m={m}
                      subtitle={mpSubtitle(m)}
                      trailing={contributionsFor(m, showContributions)}
                    />
                  ))}
                  <MoreLess
                    count={visibleMps.length}
                    expanded={expandedSections.has("mps")}
                    onClick={() => toggleSection("mps")}
                  />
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
                  <span className="flex items-center justify-center gap-1.5 font-serif text-2xl leading-none">
                    {byCounty.size}
                    <InfoTooltip
                      text="The Constitution fixes 47 counties. Mzalendo's listings also carry a Diaspora senate seat recorded as a county, so the data holds one value more than the map can draw."
                      width="w-56"
                    />
                  </span>
                  <span className="mt-1 block text-xs text-muted">counties represented</span>
                </div>
                <div className="rounded-control border border-border bg-surface p-3 text-center">
                  <span className="flex items-center justify-center gap-1.5 font-serif text-2xl leading-none">
                    {totalConstituencies}
                    <InfoTooltip
                      text="Fixed at 290 by the Constitution. This counts constituency names as they appear on mzalendo member listings; it matches today and can drift if a listing spells one differently."
                      width="w-56"
                    />
                  </span>
                  <span className="mt-1 block text-xs text-muted">constituencies matched</span>
                </div>
              </div>
              {showNominated && nominatedMembers.length > 0 && (
                <div className="mt-4">
                  <SectionLabel>Nominated members</SectionLabel>
                  {sectionRows("nominated", nominatedMembers).map((m) => (
                    <MemberRow
                      key={m.id}
                      m={m}
                      subtitle={m.party ?? m.house}
                      trailing={contributionsFor(m, showContributions)}
                    />
                  ))}
                  <MoreLess
                    count={nominatedMembers.length}
                    expanded={expandedSections.has("nominated")}
                    onClick={() => toggleSection("nominated")}
                  />
                </div>
              )}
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
      aria-pressed={active}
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

/* Per-member contribution counts for the panel rows, shown only while the
 * contributions toggle is on. */
function contributionsFor(m: MapMember, show: boolean): ReactNode {
  if (!show) return undefined;
  return (
    <span className="shrink-0 text-xs text-muted tabular-nums">
      {m.billsCount.toLocaleString()} bills · {m.topicsCount.toLocaleString()} topics
    </span>
  );
}

/* Section pagination: sections fold after ROWS_PER_SECTION rows so a long
 * county list never stretches the map column. */
function MoreLess({
  count,
  expanded,
  onClick,
}: {
  count: number;
  expanded: boolean;
  onClick: () => void;
}) {
  if (count <= ROWS_PER_SECTION) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className="my-1 cursor-pointer text-xs text-muted hover:underline"
    >
      {expanded ? "Show fewer" : `Show all ${count}`}
    </button>
  );
}

function MemberRow({
  m,
  subtitle,
  trailing,
}: {
  m: MapMember;
  subtitle: string;
  trailing?: ReactNode;
}) {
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
      <div className="min-w-0 flex-1">
        <span className="block truncate font-medium">{formatMemberName(m.name)}</span>
        <span className="block truncate text-sm text-muted">{subtitle}</span>
      </div>
      {trailing}
    </Link>
  );
}
