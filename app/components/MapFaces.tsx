/**
 * MPs' faces on a zoomed-in county. Each face sits on its constituency.
 * Faces that would overlap (central Nairobi) merge into one bubble that
 * shows two faces and "+N"; hover or tap it to list everyone in it.
 * Hovering a face shows a small member card.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import { MemberAvatar } from "~/components/MemberAvatar";
import { SeatChip } from "~/components/SeatChip";
import { formatMemberName } from "~/lib/member-name";
import type { SeatKind } from "~/lib/member-seat";
import { fromParam } from "~/lib/navigation";
import type { MapMember } from "~/lib/server/queries/members.server";

const FACE = 32;
/** Space kept between faces and bubbles, in pixels. */
const GAP = 4;
const CARD_WIDTH = 260;

export interface FaceRow {
  member: MapMember;
  kind: SeatKind;
  label: string;
  place: string | null;
}

export interface Face {
  /** Normalised constituency name, shared with the side list. */
  key: string;
  place: string;
  row: FaceRow;
  x: number;
  y: number;
}

/** Map points in viewBox units to pixels inside an svg of the given size,
 *  the way the default preserveAspectRatio ("xMidYMid meet") draws them. */
export function toPixels(
  viewBox: string,
  size: { width: number; height: number },
  points: { x: number; y: number }[]
) {
  const [vx, vy, vw, vh] = viewBox.split(" ").map(Number);
  const scale = Math.min(size.width / vw, size.height / vh);
  const offsetX = (size.width - vw * scale) / 2;
  const offsetY = (size.height - vh * scale) / 2;
  return points.map((p) => ({ x: offsetX + (p.x - vx) * scale, y: offsetY + (p.y - vy) * scale }));
}

/** Half the drawn width of a face (1) or a bubble (two faces, maybe "+N"). */
const halfWidth = (size: number) => (size === 1 ? FACE / 2 : size === 2 ? 26 : 37);

const centre = (g: Face[]) => ({
  x: g.reduce((s, f) => s + f.x, 0) / g.length,
  y: g.reduce((s, f) => s + f.y, 0) / g.length,
});

/** Start with one group per face, then keep merging any two groups whose
 *  drawn shapes would touch, until nothing overlaps. */
function group(faces: Face[]) {
  const groups = faces.map((f) => [f]);
  for (;;) {
    let pair: [number, number] | null = null;
    for (let i = 0; i < groups.length && !pair; i++) {
      for (let j = i + 1; j < groups.length && !pair; j++) {
        const a = centre(groups[i]);
        const b = centre(groups[j]);
        const touchX =
          Math.abs(a.x - b.x) < halfWidth(groups[i].length) + halfWidth(groups[j].length) + GAP;
        const touchY = Math.abs(a.y - b.y) < FACE + GAP;
        if (touchX && touchY) pair = [i, j];
      }
    }
    if (!pair) return groups;
    groups[pair[0]] = [...groups[pair[0]], ...groups[pair[1]]];
    groups.splice(pair[1], 1);
  }
}

export function MapFaces({
  faces,
  county,
  activePlace,
  onActivePlace,
  boxWidth,
  boxHeight,
}: {
  faces: Face[];
  county: string;
  activePlace: string | null;
  onActivePlace: (key: string | null) => void;
  boxWidth: number;
  boxHeight: number;
}) {
  const groups = useMemo(() => group(faces), [faces]);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    if (open === null) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const href = (row: FaceRow) =>
    `/members/${row.member.id}${fromParam("/members", `county=${county}`)}`;
  const active = faces.find((f) => f.key === activePlace);
  const activeAlone = active && groups.some((g) => g.length === 1 && g[0] === active);

  /** Place a floating box beside (x, y), flipped left if it would spill out. */
  const beside = (x: number, y: number, width: number) => ({
    left: Math.max(
      4,
      x + FACE / 2 + 8 + width > boxWidth ? x - FACE / 2 - 8 - width : x + FACE / 2 + 8
    ),
    top: Math.max(4, Math.min(y - 28, boxHeight - 120)),
    width,
  });

  return (
    <div className="pointer-events-none absolute inset-0">
      {groups.map((g, i) => {
        if (g.length === 1) {
          const f = g[0];
          const on = f.key === activePlace;
          const name = formatMemberName(f.row.member.name);
          return (
            <Link
              key={f.key}
              to={href(f.row)}
              aria-label={`${name}, MP for ${f.place}`}
              onMouseEnter={() => onActivePlace(f.key)}
              onMouseLeave={() => onActivePlace(null)}
              onFocus={() => onActivePlace(f.key)}
              onBlur={() => onActivePlace(null)}
              className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform motion-reduce:transition-none ${
                on ? "z-10 scale-125" : ""
              }`}
              style={{ left: f.x, top: f.y }}
            >
              <MemberAvatar
                name={name}
                src={f.row.member.photoUrl}
                className={`h-8 w-8 rounded-full border-2 object-cover object-top shadow-md ${
                  on ? "border-text" : "border-bg"
                }`}
                fallbackClassName="font-serif text-sm"
              />
            </Link>
          );
        }

        const { x: cx, y: cy } = centre(g);
        const on = g.some((f) => f.key === activePlace);
        const names = g.map((f) => formatMemberName(f.row.member.name));
        return (
          <div
            key={g[0].key}
            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 ${open === i ? "z-30" : ""}`}
            style={{ left: cx, top: cy }}
            onMouseEnter={() => setOpen(i)}
            onMouseLeave={() => setOpen(null)}
          >
            <button
              type="button"
              aria-expanded={open === i}
              aria-label={`${g.length} MPs close together: ${names.join(", ")}`}
              onClick={() => setOpen(open === i ? null : i)}
              className={`flex items-center rounded-full ${on ? "ring-2 ring-text ring-offset-1" : ""}`}
            >
              {g.slice(0, 2).map((f, j) => (
                <MemberAvatar
                  key={f.key}
                  name={names[j]}
                  src={f.row.member.photoUrl}
                  className={`h-8 w-8 rounded-full border-2 border-bg object-cover object-top shadow-md ${j ? "-ml-3" : ""}`}
                  fallbackClassName="font-serif text-sm"
                />
              ))}
              {g.length > 2 && (
                <span className="-ml-2.5 flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-bg bg-text px-1.5 text-xs font-semibold text-bg tabular-nums">
                  +{g.length - 2}
                </span>
              )}
            </button>

            {open === i && (
              // The 8px gap is padding, not margin, so the pointer stays
              // "inside" while it moves from the bubble to the list.
              <div
                className="absolute z-20"
                style={{
                  width: 240,
                  top: -12,
                  ...(cx + 24 + 240 > boxWidth
                    ? { right: "100%", paddingRight: 8 }
                    : { left: "100%", paddingLeft: 8 }),
                }}
              >
                <ul className="rounded-lg border border-border bg-bg p-1.5 shadow-lg">
                  <li className="px-1.5 pb-1 pt-0.5 text-[11px] text-muted">
                    {g.length} MPs close together
                  </li>
                  {g.map((f, j) => (
                    <li key={f.key}>
                      <Link
                        to={href(f.row)}
                        onMouseEnter={() => onActivePlace(f.key)}
                        onMouseLeave={() => onActivePlace(null)}
                        className={`flex min-h-11 items-center gap-2 rounded-control px-1.5 py-1 text-xs hover:bg-surface md:min-h-9 ${
                          f.key === activePlace ? "bg-surface" : ""
                        }`}
                      >
                        <MemberAvatar
                          name={names[j]}
                          src={f.row.member.photoUrl}
                          className="h-7 w-7 shrink-0 rounded-full border border-border object-cover object-top"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{names[j]}</span>
                          <span className="block truncate text-muted">MP · {f.place}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })}

      {active && activeAlone && (
        <div
          className="pointer-events-none absolute z-30 rounded-lg border border-border bg-bg px-3 py-2.5 shadow-lg"
          style={beside(active.x, active.y, CARD_WIDTH)}
        >
          {/* No photo here: the face is already on the map beside it. */}
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium">
              {formatMemberName(active.row.member.name)}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs">
              <SeatChip kind={active.row.kind} label={active.row.label} />
              <span className="truncate text-muted">{active.place}</span>
            </div>
            {active.row.member.party && (
              <div className="mt-0.5 truncate text-xs text-muted">{active.row.member.party}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
