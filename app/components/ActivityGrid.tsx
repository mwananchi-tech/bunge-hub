import type { MemberActivityMonth } from "~/lib/queries/members.server";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The 13th Parliament first sat in September 2022. */
const START = { year: 2022, month: 9 };

/** Empty, then four steps of the accent colour. Works in both themes. */
const SHADES = ["bg-surface", "bg-accent/20", "bg-accent/40", "bg-accent/65", "bg-accent/90"];

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function describe(label: string, m: MemberActivityMonth | undefined) {
  const total = m ? m.speeches + m.billsDebated + m.billsSponsored : 0;
  if (!m || total === 0) return { total: 0, lines: [`${label}`, "No activity"] };
  const parts = [
    m.speeches > 0 && plural(m.speeches, "speech", "speeches"),
    m.billsDebated > 0 && plural(m.billsDebated, "bill debated", "bills debated"),
    m.billsSponsored > 0 && plural(m.billsSponsored, "bill sponsored", "bills sponsored"),
  ].filter(Boolean) as string[];
  return {
    total,
    lines: [`${label}: ${plural(total, "activity", "activities")}`, ...parts.map((p) => `· ${p}`)],
  };
}

/**
 * A grid like GitHub's contributions chart: one row per year, one box per
 * month, darker means more activity. Hover or focus a box to see what the
 * member did that month.
 */
export function ActivityGrid({ months, now }: { months: MemberActivityMonth[]; now: string }) {
  const byMonth = new Map(months.map((m) => [m.month, m]));
  const [endYear, endMonth] = now.split("-").map(Number);
  const years = Array.from({ length: endYear - START.year + 1 }, (_, i) => START.year + i);
  const max = Math.max(1, ...months.map((m) => m.speeches + m.billsDebated + m.billsSponsored));
  const shade = (n: number) => SHADES[n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4))];

  return (
    <div>
      <div
        className="grid items-center gap-1"
        style={{ gridTemplateColumns: "2.5rem repeat(12, minmax(0, 1fr))" }}
      >
        <div />
        {MONTHS.map((m) => (
          <div key={m} className="text-center text-[11px] text-muted">
            <span className="sm:hidden">{m[0]}</span>
            <span className="hidden sm:inline">{m}</span>
          </div>
        ))}
        {years.map((year) => (
          <Row
            key={year}
            year={year}
            render={(monthIndex) => {
              const month = monthIndex + 1;
              const before = year === START.year && month < START.month;
              const after = year === endYear && month > endMonth;
              if (before || after) return <div key={month} />;
              const key = `${year}-${String(month).padStart(2, "0")}`;
              const { total, lines } = describe(`${MONTHS[monthIndex]} ${year}`, byMonth.get(key));
              const edge =
                monthIndex < 2
                  ? "left-0"
                  : monthIndex > 9
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2";
              return (
                <div
                  key={month}
                  tabIndex={0}
                  role="img"
                  aria-label={lines.join(", ").replace(/· /g, "")}
                  className={`group relative h-6 rounded sm:h-7 ${shade(total)} hover:outline-2 hover:outline-offset-1 hover:outline-text`}
                >
                  <div
                    className={`pointer-events-none absolute bottom-full z-10 mb-2 hidden whitespace-pre rounded bg-text px-2.5 py-2 text-xs leading-relaxed text-bg shadow-md group-hover:block group-focus-visible:block ${edge}`}
                  >
                    {lines.join("\n")}
                  </div>
                </div>
              );
            }}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-1 text-[11px] text-muted">
        Less
        {SHADES.map((s) => (
          <span key={s} className={`inline-block h-3 w-3 rounded-sm ${s}`} />
        ))}
        More
      </div>
      <p className="mt-2 text-xs text-muted">
        One box per month. Activity counts every speech, every bill they spoke on, and every bill
        they sponsored.
      </p>
    </div>
  );
}

function Row({ year, render }: { year: number; render: (monthIndex: number) => React.ReactNode }) {
  return (
    <>
      <div className="text-[11px] text-muted">{year}</div>
      {MONTHS.map((_, i) => render(i))}
    </>
  );
}
