/**
 * The county map on the Members page. Hover a county (mouse) for a small card
 * saying who represents it; click or tap it to zoom in, see its MPs' faces on
 * their constituencies, and list everyone who represents it in the panel beside (web) or
 * below (phone) the map.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { type Face, MapFaces, toPixels } from "~/components/MapFaces";
import { MemberAvatar } from "~/components/MemberAvatar";
import { SeatChip } from "~/components/SeatChip";
import {
  CONSTITUENCIES_BY_COUNTY,
  COUNTIES,
  COUNTY_BY_KEY,
  DIASPORA_KEY,
  MAP_HEIGHT,
  MAP_WIDTH,
  countyKey,
  zoomViewBox,
} from "~/lib/county-map";
import { formatCount, plural } from "~/lib/format";
import { formatMemberName } from "~/lib/member-name";
import { type SeatKind, memberSeat } from "~/lib/member-seat";
import { fromParam } from "~/lib/navigation";
import type { MapMember } from "~/lib/server/queries/members.server";

const FULL_VIEW = `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`;
const CARD_WIDTH = 240;
const NO_ROWS: Row[] = [];
const NO_DOTS: { name: string; x: number; y: number }[] = [];

interface Row {
  member: MapMember;
  kind: SeatKind;
  label: string;
  /** Constituency for an MP, used to match the map's dots to rows. */
  place: string | null;
}

/** "MP for Embakasi Central constituency" / "Majority Leader · MNA for Kikuyu"
 *  → "Embakasi Central" / "Kikuyu". */
function mpPlace(constituency: string | null): string | null {
  if (!constituency) return null;
  const place = constituency
    .replace(/^.*·\s*/, "")
    .replace(/^M(?:P|NA) for /i, "")
    // Drops "constituency" and anything after it, like a stray "*".
    .replace(/\s*constituency\b.*$/i, "")
    .trim();
  return place || null;
}

function seatMix(rows: Row[]) {
  const n = (kind: SeatKind) => rows.filter((r) => r.kind === kind).length;
  const mps = n("mp");
  return [
    mps > 0 && `${plural(mps, "MP", "MPs")}`,
    n("woman-rep") > 0 && "1 Woman Rep",
    n("senator") > 0 && `${plural(n("senator"), "Senator", "Senators")}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

const titleOf = (key: string) =>
  key === DIASPORA_KEY ? "Diaspora" : `${COUNTY_BY_KEY.get(key)?.name ?? key} County`;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function CountyMap({
  members,
  initialCounty,
}: {
  members: MapMember[];
  initialCounty: string | null;
}) {
  const rowsByCounty = useMemo(() => {
    const groups = new Map<string, Row[]>();
    for (const member of members) {
      if (!member.county) continue;
      const seat = memberSeat(member);
      if (!seat) continue;
      const key = countyKey(member.county);
      const row: Row = {
        member,
        kind: seat.kind,
        label: seat.label,
        place: seat.kind === "mp" ? mpPlace(member.constituency) : null,
      };
      const group = groups.get(key);
      if (group) group.push(row);
      else groups.set(key, [row]);
    }
    return groups;
  }, [members]);

  const [selected, setSelected] = useState<string | null>(
    initialCounty && (COUNTY_BY_KEY.has(initialCounty) || initialCounty === DIASPORA_KEY)
      ? initialCounty
      : null
  );
  const [hover, setHover] = useState<{ key: string; x: number; y: number } | null>(null);
  /** Normalised constituency name under the pointer, on a dot or a row. */
  const [activePlace, setActivePlace] = useState<string | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  /** Size of the map drawing, to place faces over it in pixels. */
  const [mapSize, setMapSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setMapSize({ width: el.clientWidth, height: el.clientHeight })
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const cardRef = useRef<HTMLDivElement>(null);

  /* Zoom: ease the viewBox from where it is to the picked county. */
  const target = selected && COUNTY_BY_KEY.has(selected) ? selected : null;
  /* The map box is wider than Kenya on a laptop, so frame the county to the
     box's own shape and let it fill the space. */
  // Rounded so a pixel of change in height never re-frames the county.
  const boxRatio = mapSize ? Math.round((mapSize.width / mapSize.height) * 20) / 20 : undefined;
  const targetView = target ? zoomViewBox(COUNTY_BY_KEY.get(target)!.box, boxRatio) : FULL_VIEW;
  const [viewBox, setViewBox] = useState(targetView);
  const viewRef = useRef(targetView);
  useEffect(() => {
    const from = viewRef.current.split(" ").map(Number);
    const to = targetView.split(" ").map(Number);
    // With reduced motion the first frame jumps straight to the county.
    const duration = prefersReducedMotion() ? 0 : 320;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const ease = 1 - (1 - t) ** 3;
      const next = from.map((f, i) => (f + (to[i] - f) * ease).toFixed(1)).join(" ");
      viewRef.current = next;
      setViewBox(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [targetView]);

  /* Keep the picked county in the address bar so it can be shared, without
     asking the server for the page again. */
  useEffect(() => {
    const url = new URL(window.location.href);
    if (selected) url.searchParams.set("county", selected);
    else url.searchParams.delete("county");
    window.history.replaceState(window.history.state, "", url);
  }, [selected]);

  /* Keep the hover card inside the map box. */
  useLayoutEffect(() => {
    const box = boxRef.current;
    const card = cardRef.current;
    if (!hover || !box || !card) return;
    const width = box.clientWidth;
    const height = box.clientHeight;
    const left = hover.x + 16 + CARD_WIDTH > width ? hover.x - CARD_WIDTH - 16 : hover.x + 16;
    const top = Math.min(Math.max(8, hover.y - 20), height - card.offsetHeight - 8);
    card.style.left = `${Math.max(8, left)}px`;
    card.style.top = `${top}px`;
  }, [hover]);

  function pick(key: string | null) {
    setSelected((current) => (current === key ? null : key));
    setHover(null);
    setActivePlace(null);
  }

  function hoverAt(key: string, clientX: number, clientY: number) {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({ key, x: clientX - rect.left, y: clientY - rect.top });
  }

  const rows = selected ? (rowsByCounty.get(selected) ?? NO_ROWS) : NO_ROWS;
  const hoverRows = hover ? (rowsByCounty.get(hover.key) ?? []) : [];
  const dots = target ? (CONSTITUENCIES_BY_COUNTY.get(target) ?? NO_DOTS) : NO_DOTS;
  /* Faces appear once the zoom has settled, so they never slide around. */
  const settled = viewBox === targetView;
  const faces = useMemo<Face[]>(() => {
    if (!target || !mapSize) return [];
    const mps = new Map(
      rows.filter((r) => r.kind === "mp" && r.place).map((r) => [countyKey(r.place!), r])
    );
    const withMp = dots.filter((d) => mps.has(countyKey(d.name)));
    const points = toPixels(targetView, mapSize, withMp);
    return withMp.map((d, i) => ({
      key: countyKey(d.name),
      place: d.name,
      row: mps.get(countyKey(d.name))!,
      ...points[i],
    }));
  }, [target, targetView, mapSize, rows, dots]);
  const faceKeys = new Set(faces.map((f) => f.key));
  const vbWidth = Number(viewBox.split(" ")[2]);
  const dotRadius = vbWidth / 100;
  const hasDiaspora = rowsByCounty.has(DIASPORA_KEY);
  const totalServing = members.length;

  const sections: { title: string; kind: SeatKind }[] = [
    { title: "Senator", kind: "senator" },
    { title: "Woman Rep", kind: "woman-rep" },
    { title: `MPs (${rows.filter((r) => r.kind === "mp").length})`, kind: "mp" },
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        <div
          ref={boxRef}
          className="relative rounded-lg border border-border bg-bg p-3"
          onMouseLeave={() => setHover(null)}
        >
          <div className="mb-1 flex min-h-11 items-center justify-between gap-2 text-[13px] text-muted md:min-h-8">
            {selected ? (
              <>
                <span className="truncate">
                  {titleOf(selected)}
                  {dots.length > 0 && ` · ${dots.length} constituencies`}
                </span>
                <button
                  type="button"
                  onClick={() => pick(null)}
                  className="h-11 shrink-0 rounded-control border border-border bg-bg px-3 text-[13px] font-medium text-text hover:bg-surface md:h-8"
                >
                  ← All of Kenya
                </button>
              </>
            ) : (
              <>
                <span className="hidden md:inline">Hover a county, then click it</span>
                <span className="md:hidden">Tap a county</span>
              </>
            )}
          </div>

          <div ref={mapRef} className="relative">
            <svg
              viewBox={viewBox}
              className="block h-auto w-full lg:h-[520px]"
              role="group"
              aria-label="Map of Kenya's 47 counties"
              onKeyDown={(e) => {
                if (e.key === "Escape" && selected) pick(null);
              }}
            >
              {COUNTIES.map((county) => {
                const count = rowsByCounty.get(county.key)?.length ?? 0;
                const state =
                  selected === county.key
                    ? "selected"
                    : selected
                      ? "dimmed"
                      : hover?.key === county.key
                        ? "hovered"
                        : undefined;
                return (
                  <path
                    key={county.key}
                    d={county.path}
                    className="county-path"
                    data-state={state}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selected === county.key}
                    aria-label={`${county.name} County, ${plural(count, "member", "members")}`}
                    onClick={() => pick(county.key)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        pick(county.key);
                      }
                    }}
                    onMouseMove={(e) => {
                      if (!selected) hoverAt(county.key, e.clientX, e.clientY);
                    }}
                    onFocus={(e) => {
                      if (selected) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      hoverAt(county.key, r.right, r.top + 10);
                    }}
                    onBlur={() => setHover(null)}
                  />
                );
              })}

              {dots.map((dot) => {
                const key = countyKey(dot.name);
                // Constituencies with an MP show a face instead, once settled.
                if (settled && faceKeys.has(key)) return null;
                const on = activePlace === key;
                return (
                  <g key={dot.name} aria-hidden="true">
                    <circle
                      className="constituency-dot"
                      data-on={on ? "1" : undefined}
                      cx={dot.x}
                      cy={dot.y}
                      r={dotRadius}
                      onMouseEnter={() => setActivePlace(key)}
                      onMouseLeave={() => setActivePlace(null)}
                    />
                    {on && (
                      <text
                        className="constituency-label"
                        x={dot.x + dotRadius * 1.6}
                        y={dot.y + dotRadius * 0.8}
                        fontSize={vbWidth / 40}
                      >
                        {dot.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {target && settled && mapSize && faces.length > 0 && (
              <MapFaces
                key={target}
                faces={faces}
                county={target}
                activePlace={activePlace}
                onActivePlace={setActivePlace}
                boxWidth={mapSize.width}
                boxHeight={mapSize.height}
              />
            )}
          </div>

          {hover && !selected && (
            <div
              ref={cardRef}
              className="pointer-events-none absolute z-10 rounded-lg border border-border bg-bg px-3.5 py-3 text-[13px] shadow-lg"
              style={{ width: CARD_WIDTH, left: hover.x + 16, top: hover.y }}
            >
              <div className="font-serif text-xl leading-tight">
                <span className="mr-1.5 font-sans text-[11px] font-medium tracking-[0.08em] text-muted">
                  {String(COUNTY_BY_KEY.get(hover.key)?.code ?? "").padStart(3, "0")}
                </span>
                {titleOf(hover.key)}
              </div>
              <div className="mt-2 font-serif text-lg tabular-nums">
                {hoverRows.length}{" "}
                <span className="font-sans text-xs text-muted">
                  member{hoverRows.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-muted">{seatMix(hoverRows)}</div>
              <div className="mt-2.5 text-xs font-medium text-accent">Click to view more</div>
            </div>
          )}
        </div>

        {hasDiaspora && (
          <button
            type="button"
            onClick={() => pick(DIASPORA_KEY)}
            aria-pressed={selected === DIASPORA_KEY}
            className={`mt-2 inline-flex h-11 items-center rounded-control border px-3 text-[13px] font-medium md:h-8 ${
              selected === DIASPORA_KEY
                ? "border-accent bg-accent text-white"
                : "border-border bg-bg text-text hover:bg-surface"
            }`}
          >
            Diaspora seat
          </button>
        )}
      </div>

      <section
        aria-live="polite"
        className={`rounded-lg border border-border bg-bg p-4 ${selected ? "" : "hidden lg:block"}`}
      >
        {selected ? (
          <>
            <h2 className="font-serif text-[22px] leading-tight">{titleOf(selected)}</h2>
            <p className="mt-1 text-[13px] text-muted">
              {plural(rows.length, "member", "members")} · {seatMix(rows)}
            </p>
            {sections.map(({ title, kind }) => {
              const list = rows
                .filter((r) => r.kind === kind)
                .sort((a, b) => (a.place ?? "").localeCompare(b.place ?? ""));
              if (list.length === 0) return null;
              return (
                <div key={kind}>
                  <h3 className="mt-4 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                    {title}
                  </h3>
                  <ul>
                    {list.map((row) => {
                      const placeKey = row.place ? countyKey(row.place) : null;
                      const on = placeKey !== null && placeKey === activePlace;
                      const name = formatMemberName(row.member.name);
                      return (
                        <li key={row.member.id} className="border-b border-border last:border-b-0">
                          <Link
                            to={`/members/${row.member.id}${fromParam("/members", `county=${selected}`)}`}
                            onMouseEnter={() => placeKey && setActivePlace(placeKey)}
                            onMouseLeave={() => setActivePlace(null)}
                            className={`-mx-2 flex min-h-[52px] items-center gap-2.5 rounded-control px-2 py-2 hover:bg-surface ${
                              on ? "bg-accent-subtle" : ""
                            }`}
                          >
                            <MemberAvatar
                              name={name}
                              src={row.member.photoUrl}
                              className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-[13px] font-medium">{name}</span>
                              <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs">
                                <SeatChip kind={row.kind} label={row.label} />
                                <span className="truncate text-muted">
                                  {row.kind === "mp" ? row.place : (row.member.party ?? "")}
                                </span>
                              </span>
                              {row.kind === "mp" && row.member.party && (
                                <span className="mt-0.5 block truncate text-xs text-muted">
                                  {row.member.party}
                                </span>
                              )}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </>
        ) : (
          <>
            <h2 className="font-serif text-[22px] leading-tight">Who represents you?</h2>
            <p className="mt-1 text-[13px] leading-normal text-muted">
              Hover a county to see it, click it to see everyone who represents it.
            </p>
            <h3 className="mt-4 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
              All of Kenya
            </h3>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {[
                [formatCount(totalServing), "serving members"],
                ["47", "counties"],
                ["290", "constituencies"],
              ].map(([value, label]) => (
                <div key={label} className="rounded-control bg-surface px-2 py-1.5">
                  <span className="block font-serif text-lg tabular-nums">{value}</span>
                  <span className="block text-[11px] text-muted">{label}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
