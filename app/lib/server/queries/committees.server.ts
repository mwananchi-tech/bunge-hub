import { TTL, cached } from "~/lib/server/cache.server";
import { db } from "~/lib/server/db.server";
import { CHAIR_TURN } from "~/lib/sitting-stats";

/* Committees come from Parliament's committee pages, in three tables:
 * committees (one row per committee), committee_members (one row per seat, with
 * a role) and committee_reports (the reports each committee published). Only
 * active rows count, and only committees that have members. */

export type CommitteeRole = "chairperson" | "vice_chairperson" | "member";

export type CommitteeMember = {
  memberId: string | null;
  printedName: string;
  role: CommitteeRole;
  name: string | null;
  photoUrl: string | null;
  party: string | null;
  partyAbbreviation: string | null;
  house: string | null;
  constituency: string | null;
  county: string | null;
  speeches: number;
};

/** `url` is the report's PDF on parliament.go.ke, already absolute. */
export type CommitteeReport = {
  id: string;
  title: string;
  url: string;
  uploadedMonth: Date | null;
};

/** Every committee with members, for the Committees page. */
export async function listCommittees() {
  return cached("committees.list", {}, TTL.stable, async () => {
    return db<
      {
        id: string;
        name: string;
        house: string;
        category: string | null;
        members: number;
        reports: number;
      }[]
    >`
      SELECT c.id, c.name, c.house, c.category,
             count(DISTINCT cm.id)::int AS members,
             (SELECT count(*) FROM committee_reports r
               WHERE r.committee_id = c.id AND r.active)::int AS reports
      FROM committees c
      JOIN committee_members cm ON cm.committee_id = c.id AND cm.active
      WHERE c.active
      GROUP BY c.id
      ORDER BY c.house, c.category NULLS LAST, c.name
    `;
  });
}

/** How many committees have members, for the card on the Members page. */
export async function countCommittees() {
  return cached("committees.count", {}, TTL.stable, async () => {
    const [row] = await db<{ n: number }[]>`
      SELECT count(DISTINCT c.id)::int AS n
      FROM committees c
      JOIN committee_members cm ON cm.committee_id = c.id AND cm.active
      WHERE c.active
    `;
    return row?.n ?? 0;
  });
}

export async function getCommittee(id: string) {
  return cached("committees.get", { id }, TTL.stable, async () => {
    const [row] = await db<
      { id: string; name: string; house: string; category: string | null; reports: number }[]
    >`
      SELECT c.id, c.name, c.house, c.category,
             (SELECT count(*) FROM committee_reports r
               WHERE r.committee_id = c.id AND r.active)::int AS reports
      FROM committees c
      WHERE c.id = ${id} AND c.active
    `;
    return row ?? null;
  });
}

/** Everyone on a committee: Chair, then Vice Chair, then members A to Z. Speeches
 *  are House speeches (Chair turns left out), the same count as on member pages. */
export async function getCommitteeMembers(id: string) {
  return cached("committees.members", { id }, TTL.stable, async () => {
    return db<CommitteeMember[]>`
      SELECT cm.member_id, cm.printed_name, cm.role,
             m.name, m.photo_url, m.party, m.party_abbreviation, m.house, m.constituency, m.county,
             coalesce((
               SELECT sum(ss.speech_count)
               FROM speakers sp
               JOIN sitting_speakers ss ON ss.speaker_id = sp.id AND ss.active
               WHERE sp.member_id = m.id AND sp.name !~* ${CHAIR_TURN.source}
             ), 0)::int AS speeches
      FROM committee_members cm
      LEFT JOIN members m ON m.id = cm.member_id
      WHERE cm.committee_id = ${id} AND cm.active
      ORDER BY CASE cm.role WHEN 'chairperson' THEN 0 WHEN 'vice_chairperson' THEN 1 ELSE 2 END,
               coalesce(m.name, cm.printed_name)
    `;
  });
}

/** Reports, newest first. One extra row tells the caller there are more. */
export async function getCommitteeReports(
  id: string,
  { limit = 20, q = "" }: { limit?: number; q?: string } = {}
) {
  return cached("committees.reports", { id, limit, q }, TTL.stable, async () => {
    const search = q ? db`AND r.title ILIKE ${"%" + q.replace(/[\\%_]/g, "\\$&") + "%"}` : db``;
    return db<CommitteeReport[]>`
      SELECT r.id, r.title, r.url, r.uploaded_month
      FROM committee_reports r
      WHERE r.committee_id = ${id} AND r.active ${search}
      ORDER BY r.uploaded_month DESC NULLS LAST, r.title
      LIMIT ${limit + 1}
    `;
  });
}

export async function getCommitteeReportYears(id: string) {
  return cached("committees.reportYears", { id }, TTL.stable, async () => {
    return db<{ year: number; reports: number }[]>`
      SELECT extract(year FROM uploaded_month)::int AS year, count(*)::int AS reports
      FROM committee_reports
      WHERE committee_id = ${id} AND active AND uploaded_month IS NOT NULL
      GROUP BY 1
      ORDER BY 1
    `;
  });
}

/** A member's committees and their role on each, for the chips on their profile. */
export async function getMemberCommittees(memberId: string) {
  return cached("committees.forMember", { memberId }, TTL.stable, async () => {
    return db<{ id: string; name: string; role: CommitteeRole }[]>`
      SELECT c.id, c.name, cm.role
      FROM committee_members cm
      JOIN committees c ON c.id = cm.committee_id AND c.active
      WHERE cm.member_id = ${memberId} AND cm.active
      ORDER BY CASE cm.role WHEN 'chairperson' THEN 0 WHEN 'vice_chairperson' THEN 1 ELSE 2 END,
               c.name
    `;
  });
}
