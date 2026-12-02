import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * An "i" button that sits next to a page title and opens a short, plain-language
 * explainer about Parliament. The pop-up uses the same frame as the search pop-up
 * (CommandPalette): a dimmed, blurred backdrop with a rounded card near the top.
 *
 * The text is fixed copy based on the Constitution of Kenya 2010. It reads nothing
 * from the database, so it never needs new data.
 */

export type InfoTopic = "members" | "bills" | "topics";

// Seat colours match the planned role chips: MP red, Woman Rep green, Senator gold, nominated grey.
const GREEN = "var(--color-green)";
const GREY = "color-mix(in srgb, var(--color-muted) 55%, var(--color-bg))";

interface Seat {
  n: number;
  label: string;
  how: string;
  color: string;
}

function SeatBar({ seats }: { seats: Seat[] }) {
  return (
    <>
      <div
        role="img"
        aria-label={seats.map((s) => `${s.n} ${s.label}`).join(", ")}
        className="mt-2 mb-2.5 flex h-3 gap-0.5"
      >
        {seats.map((s) => (
          <span key={s.label} className="rounded" style={{ flex: s.n, background: s.color }} />
        ))}
      </div>
      <ul className="grid gap-1.5">
        {seats.map((s) => (
          <li key={s.label} className="grid grid-cols-[10px_1fr_auto] items-baseline gap-2 text-sm">
            <i
              aria-hidden="true"
              className="h-2.5 w-2.5 translate-y-px rounded-sm"
              style={{ background: s.color }}
            />
            <span>
              {s.label} <span className="text-xs text-muted">{s.how}</span>
            </span>
            <b className="font-semibold tabular-nums">{s.n}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function Heading({ children, aside }: { children: ReactNode; aside?: string }) {
  return (
    <h3 className="mt-6 mb-1 flex items-baseline justify-between text-[15px] font-semibold">
      {children}
      {aside && <small className="text-sm font-normal text-muted">{aside}</small>}
    </h3>
  );
}

function Does({ children }: { children: ReactNode }) {
  return <div className="mt-2.5 rounded-lg bg-surface px-3 py-2.5 text-sm">{children}</div>;
}

function Words({ items }: { items: [string, string][] }) {
  return (
    <>
      <Heading>Words to know</Heading>
      <dl className="mt-2 grid gap-2 text-sm">
        {items.map(([term, meaning]) => (
          <div key={term}>
            <dt className="font-semibold">{term}</dt>
            <dd className="text-muted">{meaning}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Source({ children }: { children: ReactNode }) {
  return <p className="mt-5 border-t border-border pt-3 text-xs text-muted">{children}</p>;
}

const STEPS: [string, string][] = [
  ["Published", "Printed in the Kenya Gazette so anyone can read it."],
  ["First Reading", "The title is read out. No debate. It goes to a committee."],
  [
    "Public participation",
    "The committee asks the public and experts for their views and writes a report.",
  ],
  ["Second Reading", "Members debate the main idea, then vote."],
  ["Committee of the Whole House", "All members go through it line by line and make changes."],
  ["Third Reading", "The final vote."],
  [
    "The other House",
    "If it affects counties, both Houses must pass it. If they disagree, a joint committee tries to agree.",
  ],
  [
    "The President signs it",
    "The President has 14 days to sign or send it back. Parliament can overrule with two thirds of the vote. Once signed, it's an Act: a law.",
  ],
];

function Steps() {
  return (
    <ol className="mt-3">
      {STEPS.map(([title, text], i) => {
        const last = i === STEPS.length - 1;
        return (
          <li key={title} className="relative pb-3.5 pl-9">
            <span
              aria-hidden="true"
              className={`absolute top-0 left-0 grid h-6 w-6 place-items-center rounded-full border text-xs font-semibold ${
                last
                  ? "border-transparent bg-accent text-accent-contrast"
                  : "border-accent/25 bg-accent-subtle text-accent"
              }`}
            >
              {last ? "✓" : i + 1}
            </span>
            {!last && (
              <span
                aria-hidden="true"
                className="absolute top-[26px] bottom-0.5 left-[11.5px] w-px bg-border"
              />
            )}
            <b className="block font-semibold">{title}</b>
            <span className="text-sm text-muted">{text}</span>
          </li>
        );
      })}
    </ol>
  );
}

const TOPIC_TYPES: [string, string][] = [
  [
    "Statements",
    "A member asks for an official answer on an issue, often from their area. A committee replies at a later sitting.",
  ],
  ["Questions", "Members question Cabinet Secretaries, who come to the House to answer."],
  ["Notices of Motion", "A member gives warning that they'll ask the House to decide something."],
  [
    "From the Chair",
    "Announcements by the Speaker, like visitors in the gallery or messages from the other House.",
  ],
];

const CONTENT: Record<InfoTopic, { eyebrow: string; title: string; body: ReactNode }> = {
  members: {
    eyebrow: "About members",
    title: "Who sits in Parliament",
    body: (
      <>
        <p className="my-3">
          Kenya’s Parliament has two Houses. Together they make laws, decide how public money is
          spent, and keep an eye on the government.
        </p>
        <Heading aside="349 members">National Assembly</Heading>
        <SeatBar
          seats={[
            { n: 290, label: "MPs", how: "one per constituency", color: "var(--color-accent)" },
            { n: 47, label: "Woman Reps", how: "one per county", color: GREEN },
            { n: 12, label: "Nominated MPs", how: "picked by parties", color: GREY },
          ]}
        />
        <Does>
          <b>What they do:</b> pass laws, approve the national budget, decide how money is split
          between the national government and the counties, and question the President’s government.
        </Does>
        <Heading aside="67 members">Senate</Heading>
        <SeatBar
          seats={[
            { n: 47, label: "Senators", how: "one per county", color: "var(--color-gold)" },
            {
              n: 20,
              label: "Nominated Senators",
              how: "16 women, 2 youth, 2 for people with disabilities",
              color: GREY,
            },
          ]}
        />
        <Does>
          <b>What they do:</b> stand up for the 47 counties, share county money between them, pass
          laws that affect counties, and decide impeachment cases.
        </Does>
        <Words
          items={[
            ["Constituency", "One of 290 areas. Each one elects an MP."],
            ["County", "One of 47. Each one elects a Senator, a Woman Rep and a Governor."],
            [
              "Nominated",
              "Not voted in directly. Parties pick them, based on how many seats they won.",
            ],
            ["Speaker", "Each House has one. They run the sittings and don't vote."],
          ]}
        />
        <Source>Source: Constitution of Kenya 2010, Articles 95 to 98.</Source>
      </>
    ),
  },
  bills: {
    eyebrow: "About bills",
    title: "How a bill becomes law",
    body: (
      <>
        <p className="my-3">
          A bill is a suggested law. Only a member or a committee can bring one to the House, but
          anyone can ask their MP to. Bills about money, like taxes, can only start in the National
          Assembly.
        </p>
        <Steps />
        <Heading>Votes needed</Heading>
        <p>
          Most votes pass with <b>more than half</b> of the members who vote. Changing the
          Constitution needs <b>two thirds</b> in each House, and some changes also need a
          referendum.
        </p>
        <Words
          items={[
            ["Act", "A bill that has been signed. It's now law."],
            [
              "Kenya Gazette",
              "The government's official notice paper, where bills and laws are published.",
            ],
            ["Assent", "The President's signature on a bill."],
          ]}
        />
        <Source>Source: Constitution of Kenya 2010, Articles 109 to 116 and 256.</Source>
      </>
    ),
  },
  topics: {
    eyebrow: "About topics",
    title: "What happens in a sitting",
    body: (
      <>
        <p className="my-3">
          Every topic on this page has a label, like Statement or Question. Here is what each one
          means.
        </p>
        <div className="mt-2 grid gap-2.5">
          {TOPIC_TYPES.map(([label, text]) => (
            <div key={label} className="rounded-lg border border-border px-3 py-2.5">
              <b className="block font-semibold">{label}</b>
              <span className="text-sm text-muted">{text}</span>
            </div>
          ))}
        </div>
        <Heading>From topic to decision</Heading>
        <p>
          A <b>motion</b> is debated and then voted on. If it passes, it becomes a <b>resolution</b>
          : the House’s official view. A motion can also ask to bring in a bill, which then goes
          through the bill stages.
        </p>
        <Heading>Votes needed</Heading>
        <p>
          A vote can only happen if enough members are in the room: <b>50</b> in the National
          Assembly, <b>15</b> in the Senate. Most decisions need <b>more than half</b> of those who
          vote.
        </p>
        <Words
          items={[
            ["Motion", "A proposal for the House to decide on."],
            ["Quorum", "The smallest number of members needed in the room for a vote."],
            ["Petition", "A request any Kenyan can send to Parliament. A committee looks into it."],
          ]}
        />
        <Source>Source: Constitution of Kenya 2010, Articles 119, 121 and 122.</Source>
      </>
    ),
  },
};

export function ParliamentInfo({ topic }: { topic: InfoTopic }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { eyebrow, title, body } = CONTENT[topic];

  // Esc closes; focus moves into the pop-up on open and back to the button on close.
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const button = buttonRef.current;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      button?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={eyebrow}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:text-accent sm:h-8 sm:w-8"
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path strokeLinecap="round" d="M12 11v6M12 7.5h.01" />
        </svg>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-16 pb-4 sm:px-4 sm:pt-20 sm:pb-6"
          style={{ backgroundColor: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`info-${topic}-title`}
            className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-bg shadow-2xl"
          >
            <div className="flex items-start gap-2 border-b border-border py-4 pr-2 pl-5">
              <div>
                <div className="text-[11px] font-medium tracking-widest text-muted uppercase">
                  {eyebrow}
                </div>
                <h2 id={`info-${topic}-title`} className="mt-0.5 font-serif text-2xl leading-tight">
                  {title}
                </h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                className="ml-auto h-11 w-11 shrink-0 rounded-control text-[22px] text-muted transition-colors hover:bg-surface hover:text-text sm:h-8 sm:w-8"
              >
                ×
              </button>
            </div>
            <div className="overflow-y-auto px-5 pt-1 pb-5 text-sm leading-relaxed">{body}</div>
          </div>
        </div>
      )}
    </>
  );
}
