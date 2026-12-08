import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";

import type { MemberActivityDay } from "~/lib/queries/members.server";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY = 86_400_000;
/** 53 columns hold every week of any year, so the squares fill the width and stay square. */
const WEEKS = 53;

/** The 13th Parliament first sat on 8 September 2022. */
const FIRST_SITTING = Date.UTC(2022, 8, 8);
const FIRST_YEAR = 2022;

/** Empty, then four steps of the accent colour. Works in both themes. */
const SHADES = ["bg-surface", "bg-accent/20", "bg-accent/40", "bg-accent/65", "bg-accent/90"];

type Totals = { speeches: number; billsDebated: number; billsSponsored: number; days: number };
type Cell = { title: string; totals: Totals } | null;

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const niceDate = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
/** The Monday on or before 1 January: column 0 of that year. */
const yearStart = (y: number) => {
  const jan1 = Date.UTC(y, 0, 1);
  return jan1 - ((new Date(jan1).getUTCDay() + 6) % 7) * DAY;
};
const empty = (): Totals => ({ speeches: 0, billsDebated: 0, billsSponsored: 0, days: 0 });
const total = (t: Totals) => t.speeches + t.billsDebated + t.billsSponsored;
const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

function add(into: Totals, d: MemberActivityDay | undefined) {
  if (!d) return;
  into.speeches += d.speeches;
  into.billsDebated += d.billsDebated;
  into.billsSponsored += d.billsSponsored;
  into.days += 1;
}

function describe(title: string, t: Totals) {
  const n = total(t);
  if (n === 0) return [title, "No activity"];
  const parts = [
    t.speeches > 0 && plural(t.speeches, "speech", "speeches"),
    t.billsDebated > 0 && plural(t.billsDebated, "bill debated", "bills debated"),
    t.billsSponsored > 0 && plural(t.billsSponsored, "bill sponsored", "bills sponsored"),
  ].filter(Boolean) as string[];
  return [`${title}: ${plural(n, "activity", "activities")}`, ...parts.map((p) => `· ${p}`)];
}

/**
 * A grid like GitHub's contributions chart, with square boxes that fill the width.
 * "All time": one row per year, one square per week of the whole Parliament.
 * A year: one square per day, Monday to Friday (Parliament never sits at weekends).
 * The choice lives in the URL (?activity=2025), like the other tabs on the site.
 */
export function ActivityGrid({ days, today }: { days: MemberActivityDay[]; today: string }) {
  const [params] = useSearchParams();
  const byDay = new Map(days.map((d) => [d.day, d]));
  const end = Date.parse(`${today}T00:00:00Z`);
  const lastYear = new Date(end).getUTCFullYear();
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);
  const asked = params.get("activity");
  const view = asked && years.includes(Number(asked)) ? Number(asked) : "all";
  const inTerm = (t: number) => t >= FIRST_SITTING && t <= end;

  // Rows of cells; null means "outside this Parliament", drawn as nothing.
  const rows: { label: string; cells: Cell[] }[] = [];
  if (view === "all") {
    for (const y of years) {
      const start = yearStart(y);
      const cells: Cell[] = [];
      for (let w = 0; w < WEEKS; w++) {
        const t = empty();
        let any = false;
        for (let d = 0; d < 7; d++) {
          const day = start + (w * 7 + d) * DAY;
          if (new Date(day).getUTCFullYear() !== y || !inTerm(day)) continue;
          any = true;
          add(t, byDay.get(iso(day)));
        }
        const monday = Math.max(start + w * 7 * DAY, Date.UTC(y, 0, 1));
        cells.push(any ? { title: `Week of ${niceDate(monday)}`, totals: t } : null);
      }
      rows.push({ label: String(y), cells });
    }
  } else {
    const start = yearStart(view);
    for (let weekday = 1; weekday <= 5; weekday++) {
      const cells: Cell[] = [];
      for (let w = 0; w < WEEKS; w++) {
        const day = start + (w * 7 + weekday - 1) * DAY;
        if (new Date(day).getUTCFullYear() !== view || !inTerm(day)) {
          cells.push(null);
          continue;
        }
        const t = empty();
        add(t, byDay.get(iso(day)));
        cells.push({ title: `${WEEKDAYS[weekday]} ${niceDate(day)}`, totals: t });
      }
      // Label every other row, like GitHub: Mon, Wed, Fri.
      rows.push({ label: weekday % 2 ? WEEKDAYS[weekday] : "", cells });
    }
  }

  const all = rows.flatMap((r) => r.cells).filter((c): c is NonNullable<Cell> => c !== null);
  const max = Math.max(1, ...all.map((c) => total(c.totals)));
  const shade = (n: number) => SHADES[n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4))];
  const sum = all.reduce((s, c) => {
    s.speeches += c.totals.speeches;
    s.billsDebated += c.totals.billsDebated;
    s.billsSponsored += c.totals.billsSponsored;
    s.days += c.totals.days;
    return s;
  }, empty());

  // Month labels sit over the week that holds the 1st of each month.
  const labelYear = view === "all" ? lastYear : view;
  const months = MONTHS.map((m, i) => ({
    m,
    col: Math.floor((Date.UTC(labelYear, i, 1) - yearStart(labelYear)) / DAY / 7),
  }));

  // On a phone the grid scrolls sideways; start at the latest weeks.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [view]);

  // One tooltip for the whole grid, fixed to the screen so the scroll box can't clip it.
  const [tip, setTip] = useState<{
    el: HTMLElement;
    lines: string[];
    x: number;
    y: number;
  } | null>(null);
  const show = (el: HTMLElement, lines: string[]) => {
    const r = el.getBoundingClientRect();
    setTip({ el, lines, x: r.left + r.width / 2, y: r.top });
  };
  // On scroll, a keyboard-focused square keeps its box (focus itself scrolls the page);
  // otherwise the box closes, so it never floats away from its square.
  useEffect(() => {
    if (!tip) return;
    const onScroll = () =>
      document.activeElement === tip.el ? show(tip.el, tip.lines) : setTip(null);
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [tip]);

  const tabHref = (v: string) => {
    const next = new URLSearchParams(params);
    if (v === "all") next.delete("activity");
    else next.set("activity", v);
    const s = next.toString();
    return s ? `?${s}` : "?";
  };
  const tabs = [
    { v: "all", label: "All time" },
    ...[...years].reverse().map((y) => ({ v: String(y), label: String(y) })),
  ];

  return (
    <div>
      <div className="inline-flex max-w-full overflow-x-auto rounded border border-border">
        {tabs.map((t) => {
          const on = String(view) === t.v;
          return (
            <Link
              key={t.v}
              to={tabHref(t.v)}
              preventScrollReset
              replace
              aria-current={on ? "true" : undefined}
              className={`flex h-8 shrink-0 items-center border-r border-border px-2 text-sm last:border-r-0 sm:px-3 ${
                on ? "bg-text text-bg" : "text-muted hover:text-text"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>

      <p className="mt-4 text-sm">
        <span className="font-semibold">
          {view === "all" ? "Since September 2022" : `In ${view}`}:
        </span>{" "}
        {sum.days > 0 ? (
          <>
            active on {plural(sum.days, "sitting day", "sitting days")}
            <span className="text-muted">
              {" · "}
              {plural(sum.speeches, "speech", "speeches")}
              {sum.billsSponsored > 0 &&
                ` · ${plural(sum.billsSponsored, "bill sponsored", "bills sponsored")}`}
            </span>
          </>
        ) : (
          "no activity recorded"
        )}
      </p>

      <div ref={scroller} className="mt-2 overflow-x-auto pb-1" onMouseLeave={() => setTip(null)}>
        <div
          className="grid min-w-[52rem] items-center gap-1 sm:min-w-0"
          style={{ gridTemplateColumns: `2rem repeat(${WEEKS}, minmax(0, 1fr))` }}
        >
          {/* Covers the month labels as they scroll under the pinned year column */}
          <div
            className="sticky left-0 z-10 self-stretch bg-bg"
            style={{ gridColumn: 1, gridRow: 1 }}
          />
          {months.map(({ m, col }) => (
            <div
              key={m}
              className="text-[11px] whitespace-nowrap text-muted"
              style={{ gridColumn: col + 2, gridRow: 1 }}
            >
              {m}
            </div>
          ))}
          {rows.map((row, ri) => (
            <RowCells
              key={ri}
              row={row}
              ri={ri}
              shade={shade}
              show={show}
              hide={() => setTip(null)}
            />
          ))}
        </div>
      </div>

      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-50 rounded bg-text px-2.5 py-2 text-xs leading-relaxed whitespace-pre text-bg shadow-md"
          style={{
            left: Math.max(8, Math.min(tip.x, window.innerWidth - 8)),
            top: tip.y - 8,
            transform: `translate(${tip.x < 120 ? "-10%" : tip.x > window.innerWidth - 120 ? "-90%" : "-50%"}, -100%)`,
          }}
        >
          {tip.lines.join("\n")}
        </div>
      )}

      <div className="mt-4 flex items-center gap-1 text-[11px] text-muted">
        Less
        {SHADES.map((s) => (
          <span key={s} className={`inline-block h-3 w-3 rounded-sm ${s}`} />
        ))}
        More
      </div>
      <p className="mt-2 text-xs text-muted">
        {view === "all"
          ? "One square per week, one row per year."
          : "One square per day, Monday to Friday. Parliament usually sits Tuesday to Thursday."}{" "}
        Activity counts every speech, every bill they spoke on, and every bill they sponsored.
      </p>
    </div>
  );
}

function RowCells({
  row,
  ri,
  shade,
  show,
  hide,
}: {
  row: { label: string; cells: Cell[] };
  ri: number;
  shade: (n: number) => string;
  show: (el: HTMLElement, lines: string[]) => void;
  hide: () => void;
}) {
  return (
    <>
      {/* Sticky so the year stays visible while the grid scrolls on a phone */}
      <div
        className="sticky left-0 z-10 self-stretch bg-bg text-[11px] text-muted flex items-center"
        style={{ gridColumn: 1, gridRow: ri + 2 }}
      >
        {row.label}
      </div>
      {row.cells.map((cell, ci) => {
        if (!cell) return null;
        const lines = describe(cell.title, cell.totals);
        return (
          <div
            key={ci}
            tabIndex={0}
            role="img"
            aria-label={lines.join(", ").replace(/· /g, "")}
            className={`aspect-square rounded-sm ${shade(total(cell.totals))} hover:outline-2 hover:outline-offset-1 hover:outline-text`}
            style={{ gridColumn: ci + 2, gridRow: ri + 2 }}
            onMouseEnter={(e) => show(e.currentTarget, lines)}
            onFocus={(e) => show(e.currentTarget, lines)}
            onClick={(e) => show(e.currentTarget, lines)}
            onBlur={hide}
          />
        );
      })}
    </>
  );
}
