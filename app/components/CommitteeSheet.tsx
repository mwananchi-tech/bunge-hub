import { type ReactNode, useState } from "react";
import { Link } from "react-router";

import { MemberAvatar } from "~/components/MemberAvatar";
import { SeatChip } from "~/components/SeatChip";
import { ListSheet } from "~/components/ui/ListSheet";
import { formatMemberName } from "~/lib/member-name";
import { memberSeat } from "~/lib/member-seat";
import type { CommitteeMember, CommitteeReport } from "~/lib/queries/committees.server";

export type CommitteeTab = "members" | "reports";

const ROLE_LABEL = { chairperson: "Chair", vice_chairperson: "Vice Chair", member: null } as const;
const EYEBROW = "text-xs font-medium uppercase tracking-widest text-secondary";

/* Loader data comes through JSON, so dates may arrive as strings. */
type Serialized<T> = { [K in keyof T]: T[K] extends Date | null ? Date | string | null : T[K] };
export type MemberItem = Serialized<CommitteeMember>;
export type ReportItem = Serialized<CommitteeReport>;

/**
 * A committee's members and reports in a pop-up. On a member's profile, that
 * member (`hereId`) is listed but isn't a link, since you're already on their page.
 */
export function CommitteeSheet({
  name,
  house,
  members,
  reports,
  reportCount,
  initialTab = "members",
  hereId,
  onClose,
  footerLink,
}: {
  name: string;
  house: string;
  members: MemberItem[];
  reports: ReportItem[];
  reportCount: number;
  initialTab?: CommitteeTab;
  hereId?: string;
  onClose: () => void;
  footerLink?: ReactNode;
}) {
  const [tab, setTab] = useState<CommitteeTab>(initialTab);
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const foundMembers = query
    ? members.filter((m) =>
        [m.name ?? m.printedName, m.party, m.constituency, m.county]
          .join(" ")
          .toLowerCase()
          .includes(query)
      )
    : members;
  const foundReports = query
    ? reports.filter((r) => r.title.toLowerCase().includes(query))
    : reports;
  const leaders = members.filter((m) => m.role !== "member");
  const rest = members.filter((m) => m.role === "member");

  const count =
    tab === "members"
      ? query
        ? `${foundMembers.length} found`
        : `${members.length} members`
      : query
        ? `${foundReports.length} found`
        : reportCount > 0
          ? `${reportCount} reports, newest first`
          : "";

  return (
    <ListSheet
      title={name}
      subtitle={house}
      onClose={onClose}
      controls={
        <>
          <div className="mt-3 flex gap-2" role="tablist" aria-label="Show">
            <SheetChip on={tab === "members"} onClick={() => setTab("members")}>
              Members <span className="text-muted">{members.length}</span>
            </SheetChip>
            <SheetChip on={tab === "reports"} onClick={() => setTab("reports")}>
              Reports <span className="text-muted">{reportCount}</span>
            </SheetChip>
          </div>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tab === "members" ? "Search members" : "Search reports"}
            aria-label={tab === "members" ? "Search members" : "Search reports"}
            className="mt-3 h-11 w-full rounded-control border border-border bg-surface px-3 text-sm text-text md:h-8"
          />
        </>
      }
      footer={
        <>
          <span>{count}</span>
          {footerLink}
        </>
      }
    >
      {tab === "members" ? (
        query ? (
          <MemberList members={foundMembers} hereId={hereId} showRole empty="No members match." />
        ) : (
          <>
            {leaders.length > 0 && (
              <>
                <p className={`${EYEBROW} mt-4`}>Leadership</p>
                <MemberList members={leaders} hereId={hereId} showRole />
              </>
            )}
            <p className={`${EYEBROW} mt-6`}>Members</p>
            <MemberList members={rest} hereId={hereId} />
          </>
        )
      ) : reportCount === 0 ? (
        <p className="py-10 text-center text-sm text-muted">
          This committee hasn&apos;t published any reports.
        </p>
      ) : (
        <ReportList reports={foundReports} empty="No reports match." />
      )}
    </ListSheet>
  );
}

function SheetChip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={`inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm transition-colors md:h-8 md:px-3 ${
        on
          ? "border-accent bg-accent-subtle font-medium text-accent"
          : "border-border bg-bg text-text hover:border-accent"
      }`}
    >
      {children}
    </button>
  );
}

export function MemberList({
  members,
  hereId,
  showRole = false,
  showSpeeches = false,
  empty,
  className = "",
}: {
  members: MemberItem[];
  hereId?: string;
  showRole?: boolean;
  showSpeeches?: boolean;
  empty?: string;
  className?: string;
}) {
  if (members.length === 0)
    return empty ? <p className="py-10 text-center text-sm text-muted">{empty}</p> : null;
  return (
    <ul className={`divide-y divide-border ${className}`}>
      {members.map((m, i) => (
        <li key={m.memberId ?? `${m.printedName}-${i}`}>
          <MemberRow
            m={m}
            here={!!hereId && m.memberId === hereId}
            showRole={showRole}
            showSpeeches={showSpeeches}
          />
        </li>
      ))}
    </ul>
  );
}

function MemberRow({
  m,
  here,
  showRole,
  showSpeeches,
}: {
  m: MemberItem;
  here: boolean;
  showRole: boolean;
  showSpeeches: boolean;
}) {
  const name = formatMemberName(m.name ?? m.printedName);
  const seat = m.memberId
    ? memberSeat({ house: m.house, constituency: m.constituency, county: m.county })
    : null;
  const role = showRole ? ROLE_LABEL[m.role] : null;
  const place = seat?.place?.split(" · ")[0] ?? (seat ? null : m.constituency);

  const body = (
    <>
      <MemberAvatar
        name={name}
        src={m.photoUrl}
        className="size-11 shrink-0 rounded-full object-cover"
      />
      <div className="min-w-0 flex-1">
        {role && (
          <p className="text-[11px] font-medium uppercase tracking-widest text-secondary">{role}</p>
        )}
        <p className="text-sm font-medium">{name}</p>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted">
          {seat && <SeatChip kind={seat.kind} label={seat.label} />}
          <span className="truncate">{[place, m.party].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
      {here ? (
        <span className="shrink-0 rounded-control bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
          This profile
        </span>
      ) : showSpeeches ? (
        <span className="shrink-0 text-right text-xs text-muted">
          {m.speeches.toLocaleString()}
          <br />
          {m.speeches === 1 ? "speech" : "speeches"}
        </span>
      ) : m.memberId ? (
        <span aria-hidden="true" className="shrink-0 text-muted">
          ›
        </span>
      ) : null}
    </>
  );

  const row = "flex min-h-14 items-center gap-3 py-2";
  if (here || !m.memberId)
    return (
      <div
        className={`${row} ${here ? "opacity-70" : ""}`}
        aria-current={here ? "page" : undefined}
      >
        {body}
      </div>
    );
  return (
    <Link
      to={`/members/${m.memberId}`}
      className={`${row} group [&_p.font-medium]:group-hover:text-accent`}
    >
      {body}
    </Link>
  );
}

export function ReportList({ reports, empty }: { reports: ReportItem[]; empty?: string }) {
  if (reports.length === 0)
    return empty ? <p className="py-10 text-center text-sm text-muted">{empty}</p> : null;
  return (
    <ul className="divide-y divide-border">
      {reports.map((r) => (
        <li key={r.id}>
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="group block py-3">
            <p className="line-clamp-2 text-sm font-medium group-hover:text-accent">{r.title}</p>
            <p className="mt-0.5 text-xs text-muted">{reportMonth(r.uploadedMonth)} · PDF ↗</p>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function reportMonth(d: Date | string | null) {
  if (!d) return "No date";
  return new Date(d).toLocaleDateString("en-KE", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
