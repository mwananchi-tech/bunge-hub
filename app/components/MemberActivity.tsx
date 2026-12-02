/**
 * "Member activity" on the Members page: the top 10 MPs or Senators by
 * speeches (most or least) or by bills sponsored. One button picks the
 * ranking, underline tabs pick the House, like "Most active" on the home page.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { MemberAvatar } from "~/components/MemberAvatar";
import { SeatChip } from "~/components/SeatChip";
import { formatMemberName } from "~/lib/member-name";
import { memberSeat } from "~/lib/member-seat";
import type { MemberActivity as Activity, ActivityKind } from "~/lib/queries/members.server";

const KINDS: { id: ActivityKind; label: string; note: string }[] = [
  { id: "most-active", label: "Most active", note: "Most active: top 10 by speeches in the House" },
  { id: "least-active", label: "Least active", note: "Least active: fewest speeches in the House" },
  { id: "most-bills", label: "Bills sponsored", note: "Bills sponsored: top 10 by bills" },
];

const HOUSES = [
  { id: "mps", label: "MPs", plural: "MPs" },
  { id: "senators", label: "Senators", plural: "Senators" },
] as const;

/** Show this many on phones until "Show all 10" is tapped. */
const PHONE_COUNT = 5;

export function MemberActivity({ activity }: { activity: Activity }) {
  const [kind, setKind] = useState<ActivityKind>("most-active");
  const [house, setHouse] = useState<"mps" | "senators">("mps");
  const [showAll, setShowAll] = useState(false);
  const current = KINDS.find((k) => k.id === kind)!;
  const members = activity.top[house][kind];
  const houseLabel = HOUSES.find((h) => h.id === house)!.plural;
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
        <SortMenu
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
          Only {activity.withBills[house]} {houseLabel} have a sponsored bill in our data so far, so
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
                  ? `bill${value === 1 ? "" : "s"} sponsored`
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
                    <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs">
                      {seat && <SeatChip kind={seat.kind} label={seat.label} />}
                      <span className="truncate text-text">{seat?.place ?? m.party}</span>
                    </div>
                    <div className="mt-0.5 text-xs tabular-nums text-muted">
                      {value.toLocaleString()} {unit}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {members.length > PHONE_COUNT && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="mt-1 inline-flex min-h-11 items-center text-[13px] font-medium text-accent sm:hidden"
            >
              {showAll ? `Show top ${PHONE_COUNT}` : `Show all ${members.length}`}
            </button>
          )}
          {kind === "least-active" && (
            <p className="mt-2 text-xs leading-normal text-muted">
              Counts speeches matched to a member since 2022. A member elected in a by-election, or
              a speech not yet linked to their profile, can show few or none.
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** One button that opens a small menu of rankings. Closes on pick, on Escape
 *  and on a click anywhere else. */
function SortMenu({
  value,
  onChange,
}: {
  value: ActivityKind;
  onChange: (kind: ActivityKind) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const label = KINDS.find((k) => k.id === value)!.label;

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
    <div ref={wrapRef} className="relative shrink-0 sm:col-span-1">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Sort: ${label}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-control border border-border bg-bg px-4 text-sm font-medium text-text cursor-pointer hover:border-muted md:h-8 md:px-3"
      >
        <svg
          className="size-3.5 shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M7 12h10M11 18h2" />
        </svg>
        {/* "Sort", like "Filters", so it fits Map's width; the note beside
            it names the ranking that's on. */}
        <span className="truncate">Sort</span>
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
          {KINDS.map((k) => (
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
