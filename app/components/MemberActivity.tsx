/**
 * "Member activity" on the Members page: the top 10 MPs or Senators by
 * speeches (most or least) or by bills moved. One button picks the
 * ranking, underline tabs pick the House, like "Most active" on the home page.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { MemberAvatar } from "~/components/MemberAvatar";
import { formatCount } from "~/lib/format";
import { formatMemberName } from "~/lib/member-name";
import { memberSeat } from "~/lib/member-seat";
import type {
  MemberActivity as Activity,
  ActivityKind,
  MemberSort,
} from "~/lib/server/queries/members.server";

const KINDS: { id: ActivityKind; label: string; note: string }[] = [
  {
    id: "most-active",
    label: "Most active",
    note: "top 10 by speeches in the House",
  },
  {
    id: "least-active",
    label: "Least active",
    note: "fewest speeches in the House",
  },
  {
    id: "most-bills",
    label: "Bills moved",
    note: "top 10 by bills moved",
  },
];

const HOUSES = [
  { id: "mps", label: "MPs", plural: "MPs", house: "National Assembly" },
  { id: "senators", label: "Senators", plural: "Senators", house: "Senate" },
] as const;

/** The full Members list sort that matches each ranking, for "View all". */
const LIST_SORT: Record<ActivityKind, MemberSort> = {
  "most-active": "most-active",
  "least-active": "least-active",
  "most-bills": "most-sponsored",
};

/** Show this many on phones until "Show all 10" is tapped. */
const PHONE_COUNT = 5;

export function MemberActivity({ activity }: { activity: Activity }) {
  const [kind, setKind] = useState<ActivityKind>("most-active");
  const [house, setHouse] = useState<"mps" | "senators">("mps");
  const [showAll, setShowAll] = useState(false);
  const current = KINDS.find((k) => k.id === kind)!;
  const members = activity.top[house][kind];
  const currentHouse = HOUSES.find((h) => h.id === house)!;
  const houseLabel = currentHouse.plural;
  const viewAll = `/members?${new URLSearchParams({
    view: "list",
    house: currentHouse.house,
    sort: LIST_SORT[kind],
  })}`;
  // Too few to rank: say so instead of listing a handful.
  const tooFewBills = kind === "most-bills" && members.length < 10;

  return (
    <section aria-labelledby="member-activity" className="mt-10">
      {/* On web the heading row uses the same 8 columns as the search bar, so
          the sort button lines up with, and matches, the Map button. */}
      <div className="flex items-center justify-between gap-3 sm:grid sm:grid-cols-8 sm:gap-4">
        <div className="min-w-0 sm:col-span-7">
          <h2
            id="member-activity"
            className="text-xs font-medium uppercase tracking-widest text-muted"
          >
            Member activity
          </h2>
          <p className="mt-1 text-xs text-muted">{current.note}</p>
        </div>
        <RankMenu
          options={KINDS}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setShowAll(false);
          }}
        />
      </div>

      <div role="tablist" aria-label="House" className="mt-3 flex gap-6 border-b border-border">
        {HOUSES.map((h) => (
          <button
            key={h.id}
            type="button"
            role="tab"
            aria-selected={house === h.id}
            onClick={() => {
              setHouse(h.id);
              setShowAll(false);
            }}
            className={`-mb-px h-11 cursor-pointer border-b-2 text-sm transition-colors md:h-9 ${
              house === h.id
                ? "border-accent font-semibold text-text"
                : "border-transparent text-muted hover:text-text"
            }`}
          >
            {h.label}
          </button>
        ))}
      </div>

      {tooFewBills ? (
        <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-[13px] leading-normal text-muted">
          Only {activity.withBills[house]} {houseLabel} have moved a bill in our data so far, so
          there’s no top 10 yet.
        </p>
      ) : (
        <>
          {/* Numbers run down each column on web: 1 to 5, then 6 to 10. No
              bars, since there's no whole to measure each member against. */}
          <ol className="sm:grid sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-5 sm:gap-x-8">
            {members.map((m, i) => {
              const seat = memberSeat(m);
              const name = formatMemberName(m.name);
              const value = kind === "most-bills" ? m.bills : m.speeches;
              const unit =
                kind === "most-bills"
                  ? `bill${value === 1 ? "" : "s"} moved`
                  : `speech${value === 1 ? "" : "es"}`;
              return (
                <li
                  key={m.id}
                  className={`items-center gap-3 border-b border-border py-2.5 sm:[&:nth-child(5n)]:border-b-0 ${
                    !showAll && i >= PHONE_COUNT ? "hidden sm:flex" : "flex"
                  }`}
                >
                  <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted">
                    {i + 1}
                  </span>
                  <Link to={`/members/${m.id}`} className="shrink-0" tabIndex={-1} aria-hidden>
                    <MemberAvatar
                      name={name}
                      src={m.photoUrl}
                      className="h-9 w-9 rounded-full border border-border object-cover object-top"
                      fallbackClassName="font-serif text-xs font-medium"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/members/${m.id}`}
                      className="block truncate text-sm font-medium text-accent hover:underline"
                    >
                      {name}
                    </Link>
                    {/* No seat chip: the MPs / Senators tab already says it */}
                    <div className="mt-0.5 truncate text-xs text-text">
                      {seat?.place ?? m.party}
                    </div>
                    <div className="mt-0.5 text-xs tabular-nums text-muted">
                      {formatCount(value)} {unit}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {kind === "least-active" && (
            <p className="mt-2 text-xs leading-normal text-muted">
              Counts speeches matched to a member since 2022. A member elected in a by-election, or
              a speech not yet linked to their profile, can show few or none.
            </p>
          )}
        </>
      )}
      {/* Phone: "Show all 10" and "View all" share one row, 24px apart */}
      <div className="mt-1 flex flex-wrap items-center gap-x-6">
        {members.length > PHONE_COUNT && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex min-h-11 cursor-pointer items-center text-[13px] font-medium text-accent sm:hidden"
          >
            {showAll ? `Show top ${PHONE_COUNT}` : `Show all ${members.length}`}
          </button>
        )}
        {/* The whole House in this order, where filters and search still work */}
        <Link
          to={viewAll}
          className="inline-flex min-h-11 items-center text-[13px] font-medium text-accent hover:underline md:min-h-8"
        >
          View all {houseLabel} →
        </Link>
      </div>
    </section>
  );
}

/** One button that opens a small menu of rankings, named after the one that
 *  is on. Closes on pick, on Escape and on a click anywhere else. Used here
 *  and above the full Members list, so ranking never lives in Filters. */
export function RankMenu<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const current = options.find((k) => k.id === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    // On web the button is at least Map's width with its right edge in line
    // with Map's; a longer ranking name grows it to the left.
    <div ref={wrapRef} className="relative shrink-0 sm:col-span-1 sm:flex sm:justify-end">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Ranking: ${current.label}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-control border border-border bg-bg px-4 text-sm font-medium text-text cursor-pointer hover:border-muted sm:min-w-full sm:shrink-0 md:h-8 md:px-3"
      >
        {/* Names the ranking that's on */}
        <span>{current.label}</span>
        <span aria-hidden className="text-[10px]">
          ▾
        </span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Rank members by"
          className="absolute right-0 top-full z-20 mt-1 min-w-52 rounded-lg border border-border bg-bg p-1 shadow-lg"
        >
          {options.map((k) => (
            <button
              key={k.id}
              type="button"
              role="menuitemradio"
              aria-checked={k.id === value}
              onClick={() => {
                onChange(k.id);
                setOpen(false);
                buttonRef.current?.focus();
              }}
              className={`flex h-11 w-full items-center justify-between rounded-control px-3 text-left text-sm text-text hover:bg-surface md:h-9 ${
                k.id === value ? "font-semibold" : ""
              }`}
            >
              {k.label}
              {k.id === value && (
                <span aria-hidden className="text-accent">
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
