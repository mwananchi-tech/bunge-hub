import { type ReactNode, useEffect, useRef, useState } from "react";

import { useScrollLock } from "~/lib/hooks/use-scroll-lock";

/**
 * An "i" button that sits next to a page title and opens a short, plain-language
 * explainer about Parliament. The pop-up uses the same frame as the search pop-up
 * (CommandPalette): a dimmed, blurred backdrop with a rounded card near the top.
 *
 * The text is fixed copy based on the Constitution of Kenya 2010. It reads nothing
 * from the database, so it never needs new data. The sittings explainer's typical
 * lengths and counts were measured once from the transcripts (December 2026).
 */

export type InfoTopic = "members" | "bills" | "topics" | "sittings";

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

/** A numbered timeline; the last step gets a tick. `time` is an optional
 *  note beside a step's title, like how long it usually takes. */
function Steps({ steps }: { steps: [string, string, string?][] }) {
  return (
    <ol className="mt-3">
      {steps.map(([title, text, time], i) => {
        const last = i === steps.length - 1;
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
            <span className="flex items-baseline justify-between gap-3">
              <b className="font-semibold">{title}</b>
              {time && <small className="shrink-0 text-xs text-muted tabular-nums">{time}</small>}
            </span>
            <span className="text-sm text-muted">{text}</span>
          </li>
        );
      })}
    </ol>
  );
}

/* The order of business both Houses follow. The order and the typical lengths
   come from the transcripts: section order across 1,000+ sittings since
   September 2022, and median lengths from the sittings whose video is matched
   to the transcript. */
const SITTING_STEPS: [string, string, string?][] = [
  [
    "Prayers and quorum",
    "The sitting opens with a prayer. If too few members are in the room, the Speaker has the Quorum Bell rung, for up to 10 minutes, to call them in.",
    "a few minutes",
  ],
  ["Papers laid", "Reports and documents are put before the House for members to read.", "~3 min"],
  [
    "From the Chair",
    "The Speaker's announcements: visitors in the gallery, messages from the other House, rulings.",
    "~10–15 min",
  ],
  ["Notices of Motion", "Members give warning of motions they will bring later.", "~3 min"],
  [
    "Questions and Statements",
    "Members raise issues, often from their area, and ask the government for answers. Cabinet Secretaries come to answer questions.",
    "~20 min to an hour",
  ],
  [
    "Bills and motions",
    "The main business, set out on the day's Order Paper: debates on bills and motions, and votes.",
    "most of the sitting",
  ],
  ["Adjournment", "The Speaker ends the sitting and names when the House meets next."],
];

/* Sittings outside the usual order. Based on the Constitution; each kind also
   appears in the transcripts (joint sittings for the President's address,
   "Approval of nominee" motions, "Business to be considered during the
   special sittings"). */
const SPECIAL_SITTINGS: [string, string][] = [
  [
    "Special sittings",
    "When a House is on a break (recess), it can be called back for urgent business. The sitting is announced in the Kenya Gazette.",
  ],
  [
    "The President's address",
    "Both Houses meet together in a joint sitting to hear the President: at the opening of a new Parliament, once a year on the state of the nation, and at other times the President chooses. Members then debate a motion thanking the President for the address.",
  ],
  [
    "Impeachment",
    "The National Assembly can impeach the President or Deputy President, and a county assembly can impeach its Governor. The Senate then holds the trial: it hears the charges and evidence, and votes. Removing a President takes two thirds of all Senators.",
  ],
  [
    "Approving nominees",
    "Cabinet Secretaries and other top officials need Parliament's approval. A committee interviews (vets) each nominee, then the House debates the committee's report and votes.",
  ],
  [
    "Summoning a Cabinet Secretary",
    "A House or its committees can summon anyone, including a Cabinet Secretary, to answer questions or give evidence. Cabinet Secretaries also come to the House to answer members' questions.",
  ],
];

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
        <Steps steps={STEPS} />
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
  sittings: {
    eyebrow: "About sittings",
    title: "A sitting, start to finish",
    body: (
      <>
        <p className="my-3">
          A sitting is one meeting of a House. Both Houses usually sit on{" "}
          <b>Tuesday, Wednesday and Thursday afternoons</b>, and on Wednesday mornings too. Every
          sitting follows the same order, and the Hansard records every word.
        </p>
        <Steps steps={SITTING_STEPS} />
        <p className="text-muted">
          Not every sitting has every part, but the order stays the same. Times are typical, from
          sittings with a video.
        </p>
        <p className="mt-3">
          The Quorum Bell is a familiar sound: it comes up in about two of every three National
          Assembly sittings.
        </p>
        <Heading>How a vote happens</Heading>
        <p>
          When debate ends, the Speaker <b>puts the Question</b>. Members call out “Aye” or “No”,
          and the Speaker says which side won. The Hansard notes it as{" "}
          <i>(Question put and agreed to)</i>. Most votes on bills and motions go this way.
        </p>
        <ul className="mt-2 grid list-disc gap-1.5 pl-5">
          <li>
            <b>Put off.</b> The vote is often moved to a later sitting, usually because too few
            members are in. This happens in about two of every five sittings.
          </li>
          <li>
            <b>Division.</b> If members challenge the result, the Division Bell rings and each
            member votes. The Hansard then lists who voted Aye and who voted No. This is much more
            common in the Senate.
          </li>
          <li>
            <b>County delegations.</b> On bills about counties, the Senate votes county by county:
            each of the 47 counties casts one vote.
          </li>
          <li>
            <b>Bills.</b> A bill gets a vote after its Second Reading, is gone through line by line
            in the Committee of the Whole House, and is then “read a Third Time and passed”.
          </li>
        </ul>
        <Heading>Special sittings</Heading>
        <p className="mb-2 text-muted">Some sittings are set aside for one piece of business.</p>
        <div className="grid gap-2.5">
          {SPECIAL_SITTINGS.map(([label, text]) => (
            <div key={label} className="rounded-lg border border-border px-3 py-2.5">
              <b className="block font-semibold">{label}</b>
              <span className="text-sm text-muted">{text}</span>
            </div>
          ))}
        </div>
        <Heading>In a typical sitting</Heading>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <Does>
            <b className="block font-serif text-2xl">46</b>
            <span className="text-muted">MPs speak in the National Assembly</span>
          </Does>
          <Does>
            <b className="block font-serif text-2xl">28</b>
            <span className="text-muted">Senators speak in the Senate</span>
          </Does>
        </div>
        <Heading>On a sitting page</Heading>
        <p>
          The transcript follows the order above. When Parliament has a recording, each part links
          to the moment it starts in the video.
        </p>
        <Words
          items={[
            ["Hansard", "The official word-for-word record of what is said in the House."],
            ["Order Paper", "The day's agenda, published before each sitting."],
            [
              "Quorum",
              "The smallest number of members needed in the room for a vote: 50 in the National Assembly, 15 in the Senate.",
            ],
            ["Adjourn", "To end a sitting until the next one."],
          ]}
        />
        <Source>
          Source: Constitution of Kenya 2010, Articles 121, 122, 123, 125, 126, 132, 145, 152, 153
          and 181; the County Governments Act, section 33; and each House’s Standing Orders. Order,
          times and counts from the Hansard transcripts on Bunge Hub.
        </Source>
      </>
    ),
  },
};
export function ParliamentInfo({ topic }: { topic: InfoTopic }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { eyebrow, title, body } = CONTENT[topic];

  useScrollLock(open);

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
