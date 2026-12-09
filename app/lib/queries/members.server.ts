import { TTL, cached } from "~/lib/cache.server";
import { db } from "~/lib/db.server";
import { CHAIR_TURN } from "~/lib/sitting-stats";

export type MemberSort = "name" | "most-active" | "least-active" | "most-sponsored";
export type MemberType = "elected" | "nominated" | "woman-rep";

/* committees is a JSONB array of raw strings scraped from mzalendo. Real
 * committee seats read like "Member of the Education committee." or
 * "Chairperson of the Finance and National Planning committee. from June 2024".
 * The same array also holds schooling, jobs, motions and statements, which
 * made the filter list 447 "committees". Only strings in the seat pattern
 * count, and the committee name is the part in the middle (group 3). That
 * leaves 45 National Assembly and 21 Senate committees. */
const COMMITTEE_SEAT =
  "^(a |the )?(member|chair|chairperson|vice[- ]chair|vice[- ]chairperson|ex[- ]officio member) of the (.+?) committee\\.?( from .*)?$";
const committeeName = (column: ReturnType<typeof db>) =>
  db`regexp_replace(${column}, ${COMMITTEE_SEAT}, ${"\\3"}, 'i')`;

function committeeFilter(committee: string | undefined) {
  return committee
    ? db`AND EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(m.committees) AS c
        WHERE c ~* ${COMMITTEE_SEAT} AND ${committeeName(db`c`)} = ${committee}
      )`
    : db``;
}

export async function getCommitteesByHouse(house?: string) {
  return cached("members.getCommitteesByHouse", { house }, TTL.stable, async () => {
    const houseFilter = house ? db`AND m.house = ${house}` : db``;
    // jsonb_array_elements_text lateral-joins each member to their committees
    // array, giving one row per (member, committee) pair.
    return db`
    SELECT ${committeeName(db`c`)} AS name, count(DISTINCT m.id)::int AS members
    FROM members m, jsonb_array_elements_text(m.committees) AS c
    WHERE m.parliament = '13th-parliament'
      AND m.committees IS NOT NULL
      AND c ~* ${COMMITTEE_SEAT}
    ${houseFilter}
    GROUP BY 1
    ORDER BY members DESC, name
  `;
  });
}

/** A ranked list (any sort but A to Z) covers the same people as Member
 *  activity: serving members, Speakers left out. Otherwise "View all" would
 *  open with the Speaker on top and former members at the bottom. */
function rankedFilter(sort: MemberSort | undefined) {
  return sort && sort !== "name"
    ? db`AND m.standing_end IS NULL
        AND coalesce(m.role, '') !~* 'speaker'
        AND coalesce(m.constituency, '') !~* 'speaker'`
    : db``;
}

export async function countMembers({
  house,
  q,
  committee,
  memberType,
  sort,
}: {
  house?: string;
  q?: string;
  committee?: string;
  memberType?: MemberType;
  sort?: MemberSort;
} = {}) {
  const houseFilter = house ? db`AND m.house = ${house}` : db``;
  const searchFilter = q
    ? db`AND (m.name ILIKE ${"%" + q + "%"} OR m.party ILIKE ${"%" + q + "%"} OR m.constituency ILIKE ${"%" + q + "%"} OR m.county ILIKE ${"%" + q + "%"} OR m.party_abbreviation ILIKE ${q.trim()})`
    : db``;
  const committeeWhere = committeeFilter(committee);
  const typeFilter =
    memberType === "nominated"
      ? db`AND m.constituency ILIKE ${"nominated%"}`
      : memberType === "woman-rep"
        ? db`AND m.constituency ILIKE ${"Woman Representative%"}`
        : memberType === "elected"
          ? db`AND m.constituency NOT ILIKE ${"nominated%"} AND (m.constituency NOT ILIKE ${"Woman Representative%"} OR m.constituency IS NULL)`
          : db``;
  const [r] = await db`
    SELECT count(*)::int AS n FROM members m
    WHERE m.parliament = '13th-parliament'
    ${houseFilter} ${searchFilter} ${committeeWhere} ${typeFilter} ${rankedFilter(sort)}
  `;
  return r.n as number;
}

export async function listMembers({
  house,
  sort = "name",
  q,
  committee,
  memberType,
  page = 1,
  limit = 36,
}: {
  house?: string;
  sort?: MemberSort;
  q?: string;
  committee?: string;
  memberType?: MemberType;
  page?: number;
  limit?: number;
} = {}) {
  return cached(
    "members.listMembers",
    { house, sort, q, committee, memberType, page, limit },
    TTL.list,
    async () => {
      const offset = (page - 1) * limit;
      const houseFilter = house ? db`AND m.house = ${house}` : db``;
      const typeFilter =
        memberType === "nominated"
          ? db`AND m.constituency ILIKE ${"nominated%"}`
          : memberType === "woman-rep"
            ? db`AND m.constituency ILIKE ${"Woman Representative%"}`
            : memberType === "elected"
              ? db`AND m.constituency NOT ILIKE ${"nominated%"} AND (m.constituency NOT ILIKE ${"Woman Representative%"} OR m.constituency IS NULL)`
              : db``;
      const searchFilter = q
        ? db`
    AND (
      m.name         ILIKE ${"%" + q + "%"} OR
      m.party        ILIKE ${"%" + q + "%"} OR
      m.constituency ILIKE ${"%" + q + "%"} OR
      m.county       ILIKE ${"%" + q + "%"} OR
      -- Party initials ("ODM") match whole, so "DA" doesn't find UDA.
      m.party_abbreviation ILIKE ${q.trim()}
    )
  `
        : db``;
      const committeeWhere = committeeFilter(committee);
      const orderBy =
        sort === "most-active"
          ? db`ORDER BY total_speeches DESC NULLS LAST, m.name`
          : sort === "least-active"
            ? db`ORDER BY total_speeches ASC  NULLS LAST, m.name`
            : sort === "most-sponsored"
              ? db`ORDER BY bills_sponsored DESC NULLS LAST, m.name`
              : db`ORDER BY m.name`;

      // Chair turns are left out of speeches (see CHAIR_TURN), as in Member activity.
      // bills_sponsored uses a correlated subquery rather than a LEFT JOIN to avoid
      // multiplying sitting_speakers rows. Joining bills directly inflates speech counts
      // because each bill adds rows to the aggregate.
      return db`
    SELECT m.id, m.name, m.photo_url, m.party, m.house, m.constituency, m.county,
           m.role, m.speeches_total, m.bills_total, m.standing_end,
           coalesce(sum(ss.speech_count), 0)::int                     AS total_speeches,
           (SELECT count(*) FROM bills b WHERE b.sponsor_id = m.id
              AND EXISTS (SELECT 1 FROM bill_mentions dbm WHERE dbm.bill_id = b.id AND dbm.active))::int AS bills_sponsored
    FROM members m
    LEFT JOIN speakers sp ON sp.member_id = m.id AND sp.name !~* ${CHAIR_TURN.source}
    LEFT JOIN sitting_speakers ss ON ss.speaker_id = sp.id AND ss.active
    WHERE m.parliament = '13th-parliament'
    ${houseFilter}
    ${typeFilter}
    ${searchFilter}
    ${committeeWhere}
    ${rankedFilter(sort)}
    GROUP BY m.id
    ${orderBy}
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
    }
  );
}

export async function getMemberById(id: string) {
  const [m] = await db`
    SELECT m.id, m.name, m.photo_url, m.party, m.house, m.constituency, m.county,
           m.biography, m.positions, m.committees, m.party_abbreviation,
           m.speeches_total, m.bills_total, m.speeches_last_year,
           m.status, m.standing_end, m.standing_ended_on, m.standing_source_url,
           source.source_url, source.base_url AS source_base_url
    FROM members m
    LEFT JOIN LATERAL (
      SELECT ms.source_url, ds.base_url
      FROM member_sources ms
      JOIN data_sources ds ON ds.id = ms.data_source_id
      WHERE ms.member_id = m.id
      ORDER BY ms.last_seen_at DESC, ms.id
      LIMIT 1
    ) source ON TRUE
    WHERE m.id = ${id}
  `;
  return m ?? null;
}

export async function resolveLegacyMemberSlug(slug: string) {
  const rows = await db<{ id: string }[]>`
    SELECT DISTINCT candidate.id
    FROM (
      SELECT m.id
      FROM members m
      WHERE m.slug = ${slug}
         OR regexp_replace(regexp_replace(split_part(m.url, '?', 1), '/+$', ''), '^.*/', '') = ${slug}

      UNION

      SELECT ms.member_id AS id
      FROM member_sources ms
      WHERE regexp_replace(regexp_replace(split_part(ms.source_url, '?', 1), '/+$', ''), '^.*/', '') = ${slug}
    ) candidate
    ORDER BY candidate.id
    LIMIT 2
  `;
  return rows.map((row) => row.id);
}

/** Turns what a reader typed into an ILIKE pattern, so % and _ are matched as text. */
function likeText(q: string) {
  return `%${q.trim().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
}

export async function getMemberBills(
  memberId: string,
  { limit = 20, offset = 0, q = "" }: { limit?: number; offset?: number; q?: string } = {}
) {
  // Groups by bill rather than by mention so a member who spoke at multiple stages
  // of the same bill gets one row with cumulative speech count and all distinct stages.
  return db`
    SELECT b.id, b.name, b.bill_number, b.year,
           count(DISTINCT bms.bill_mention_id)::int        AS segments,
           sum(bms.speech_count)::int                      AS speeches,
           array_agg(DISTINCT bm.stage)
             FILTER (WHERE bm.stage IS NOT NULL)           AS stages,
           min(bm.date)                                    AS first_seen,
           max(bm.date)                                    AS last_seen
    FROM bill_mention_speakers bms
    JOIN bill_mentions bm ON bm.id = bms.bill_mention_id
    JOIN bills b ON b.id = bm.bill_id
    JOIN speakers sp ON sp.id = bms.speaker_id
    WHERE sp.member_id = ${memberId}
      AND bms.active
      AND bm.active
      ${q.trim() ? db`AND b.name ILIKE ${likeText(q)}` : db``}
    GROUP BY b.id
    ORDER BY last_seen DESC, speeches DESC
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
}

/**
 * A member's topics, newest first, with an optional search and topic kind.
 * GROUP BY (title, section_type, date, house) rather than topic id to collapse two
 * classes of duplicates at read time without touching the underlying data:
 * 1. A member may have multiple speaker rows (name variants) all linked to the same topic.
 * 2. mzalendo occasionally publishes the same sitting under two different URLs, producing
 *    two topic records with identical content but different UUIDs. min(t.id::text)::uuid
 *    picks one canonical id for navigation; max() picks the best available summary.
 */
export async function getMemberTopics(
  memberId: string,
  {
    limit = 30,
    offset = 0,
    q = "",
    typePattern = null,
  }: { limit?: number; offset?: number; q?: string; typePattern?: string | null } = {}
) {
  return cached(
    "members.getMemberTopics",
    { memberId, limit, offset, q, typePattern },
    TTL.detail,
    async () => db`
    SELECT min(t.id::text)::uuid AS id, t.title, t.section_type,
           max(ts.speech_count) AS speech_count,
           max(ts.summary)      AS summary,
           s.date, s.house
    FROM topic_speakers ts
    JOIN topics t ON t.id = ts.topic_id
    JOIN sittings s ON s.id = t.sitting_id
    JOIN speakers sp ON sp.id = ts.speaker_id
    WHERE sp.member_id = ${memberId}
      AND ts.active
      AND t.active
      ${q.trim() ? db`AND t.title ILIKE ${likeText(q)}` : db``}
      ${typePattern ? db`AND t.section_type ILIKE ${typePattern}` : db``}
    GROUP BY t.title, t.section_type, s.date, s.house
    ORDER BY s.date DESC
    LIMIT ${limit + 1} OFFSET ${offset}
  `
  );
}

/**
 * How many topics a member spoke on, counted the same way as getMemberTopics
 * (duplicates collapsed), split by section name so the page can count each kind.
 */
export async function getMemberTopicSections(memberId: string) {
  return cached("members.getMemberTopicSections", { memberId }, TTL.detail, async () => {
    const rows = await db`
    SELECT section_type, count(*)::int AS count
    FROM (
      SELECT t.section_type
      FROM topic_speakers ts
      JOIN topics t ON t.id = ts.topic_id
      JOIN sittings s ON s.id = t.sitting_id
      JOIN speakers sp ON sp.id = ts.speaker_id
      WHERE sp.member_id = ${memberId}
        AND ts.active
        AND t.active
      GROUP BY t.title, t.section_type, s.date, s.house
    ) grouped
    GROUP BY section_type
  `;
    return rows.map((r) => ({ sectionType: r.sectionType as string, count: r.count as number }));
  });
}

/** Bills the member moved. `bills.sponsor` is whoever said "I beg to move" in the
 *  debate (msingi's bill extraction), so it is the mover, not the sponsor: the
 *  Leader of the Majority moves most government bills. The UI says "moved"; the
 *  `sponsor`/`sponsored` names stay in code and URLs (?list=sponsored) so links keep working. */
export async function getMemberSponsoredBills(memberId: string) {
  return db`
    SELECT b.id, b.name, b.bill_number, b.year,
           count(DISTINCT bm.sitting_id)::int  AS sittings,
           array_agg(DISTINCT bm.stage)
             FILTER (WHERE bm.stage IS NOT NULL) AS stages,
           min(bm.date) AS first_seen,
           max(bm.date) AS last_seen
    FROM bills b
    JOIN bill_mentions bm ON bm.bill_id = b.id AND bm.active
    WHERE b.sponsor_id = ${memberId}
    GROUP BY b.id
    ORDER BY max(bm.date) DESC NULLS LAST, b.name
  `;
}

export async function getMemberBillCount(memberId: string) {
  const [r] = await db`
    SELECT count(DISTINCT b.id)::int AS count
    FROM bill_mention_speakers bms
    JOIN bill_mentions bm ON bm.id = bms.bill_mention_id
    JOIN bills b ON b.id = bm.bill_id
    JOIN speakers sp ON sp.id = bms.speaker_id
    WHERE sp.member_id = ${memberId}
      AND bms.active
      AND bm.active
  `;
  return r.count as number;
}

export async function getMemberStats(memberId: string) {
  const [stats] = await db`
    SELECT
      count(DISTINCT ss.sitting_id)::int AS sittings_attended,
      sum(ss.speech_count)::int          AS total_speeches
    FROM sitting_speakers ss
    JOIN speakers sp ON sp.id = ss.speaker_id
    WHERE sp.member_id = ${memberId}
      AND ss.active
  `;
  return stats;
}

export type MapMember = {
  id: string;
  name: string;
  photoUrl: string | null;
  party: string | null;
  house: string;
  role: string | null;
  constituency: string | null;
  /** Null for members with no county: nominated members and the ex-officio
   *  Speaker. The map groups county members client-side; nominated ones are
   *  listed behind the Nominated toggle. */
  county: string | null;
  /** Set once service has ended: deceased, resigned, recalled, or
   *  term_ended. The map only shows members still serving, since a county
   *  with a by-election replacement would otherwise show two MPs. */
  standingEnd: string | null;
};

/** All serving members of the current parliament; the members map groups
 *  these client-side. Members whose service ended are excluded so county
 *  counts reflect who represents the seat now. There are no per-member bill
 *  or topic counts: those subqueries made this take about 15 seconds, and
 *  the map only needs to say who represents each county. */
export async function listMembersWithCounty() {
  return db<MapMember[]>`
    SELECT m.id, m.name, m.photo_url, m.party, m.house, m.role,
           m.constituency, m.county, m.standing_end
    FROM members m
    WHERE m.parliament = '13th-parliament'
      AND m.standing_end IS NULL
    ORDER BY m.name
  `;
}

export type ActivityKind = "most-active" | "least-active" | "most-bills";

export type ActivityMember = {
  id: string;
  name: string;
  photoUrl: string | null;
  party: string | null;
  house: string;
  constituency: string | null;
  county: string | null;
  speeches: number;
  bills: number;
};

export type MemberActivity = {
  /** All members of the 13th Parliament per House, as on the home page. */
  counts: { mps: number; senators: number };
  /** Top 10 per House and ranking. Bills only lists members with at least
   *  one bill moved, so a House with few bills in the data shows fewer. */
  top: Record<"mps" | "senators", Record<ActivityKind, ActivityMember[]>>;
  /** How many serving members per House have moved a bill. */
  withBills: { mps: number; senators: number };
};

/** The "Member activity" section on Members: serving members only, Speakers
 *  left out. One query for everyone, ranked here, since there are only about
 *  400 rows. Turns spent chairing a sitting ("The Temporary Speaker (Hon. ...)")
 *  are left out of speeches, the same rule the sitting page uses, so an MP who
 *  often chairs isn't ranked "most active" for calling the next speaker. */
export async function getMemberActivity(limit = 10): Promise<MemberActivity> {
  return cached("members.getMemberActivity", { limit }, TTL.list, async () => {
    const [rows, [counts]] = await Promise.all([
      db<ActivityMember[]>`
      SELECT m.id, m.name, m.photo_url, m.party, m.house, m.constituency, m.county,
             coalesce(sum(ss.speech_count), 0)::int AS speeches,
             (SELECT count(*) FROM bills b WHERE b.sponsor_id = m.id
                AND EXISTS (SELECT 1 FROM bill_mentions dbm WHERE dbm.bill_id = b.id AND dbm.active))::int AS bills
      FROM members m
      LEFT JOIN speakers sp ON sp.member_id = m.id AND sp.name !~* ${CHAIR_TURN.source}
      LEFT JOIN sitting_speakers ss ON ss.speaker_id = sp.id AND ss.active
      WHERE m.parliament = '13th-parliament'
        AND m.standing_end IS NULL
        AND coalesce(m.role, '') !~* 'speaker'
        AND coalesce(m.constituency, '') !~* 'speaker'
      GROUP BY m.id
    `,
      db<{ mps: number; senators: number }[]>`
      SELECT count(*) FILTER (WHERE house = 'National Assembly')::int AS mps,
             count(*) FILTER (WHERE house = 'Senate')::int AS senators
      FROM members
      WHERE parliament = '13th-parliament'
    `,
    ]);

    const byName = (a: ActivityMember, b: ActivityMember) => a.name.localeCompare(b.name);
    const rank = (house: string) => {
      const members = rows.filter((m) => m.house === house);
      return {
        "most-active": [...members]
          .sort((a, b) => b.speeches - a.speeches || byName(a, b))
          .slice(0, limit),
        "least-active": [...members]
          .sort((a, b) => a.speeches - b.speeches || byName(a, b))
          .slice(0, limit),
        "most-bills": members
          .filter((m) => m.bills > 0)
          .sort((a, b) => b.bills - a.bills || byName(a, b))
          .slice(0, limit),
      };
    };
    const withBills = (house: string) =>
      rows.filter((m) => m.house === house && m.bills > 0).length;

    return {
      counts,
      top: { mps: rank("National Assembly"), senators: rank("Senate") },
      withBills: { mps: withBills("National Assembly"), senators: withBills("Senate") },
    };
  });
}

export interface MemberActivityDay {
  /** "2025-07-16" */
  day: string;
  speeches: number;
  billsDebated: number;
  billsSponsored: number;
}

/**
 * A member's activity per sitting day, for the grid on their profile.
 * The grid groups the days into weeks (All time) or shows them one by one (a year).
 * Speeches are counted the same way as the header total (getMemberStats).
 * A bill counts once on each day the member spoke on it.
 * A bill they moved counts on the day it was first mentioned in Parliament,
 * because bills have no "date introduced" of their own.
 */
export async function getMemberActivityByDay(memberId: string): Promise<MemberActivityDay[]> {
  return cached("members.getMemberActivityByDay", { memberId }, TTL.detail, async () => {
    const rows = await db`
    WITH speeches AS (
      SELECT to_char(s.date, 'YYYY-MM-DD') AS day, sum(ss.speech_count)::int AS n
      FROM sitting_speakers ss
      JOIN speakers sp ON sp.id = ss.speaker_id
      JOIN sittings s ON s.id = ss.sitting_id
      WHERE sp.member_id = ${memberId}
        AND ss.active
      GROUP BY 1
    ),
    debated AS (
      SELECT to_char(bm.date, 'YYYY-MM-DD') AS day, count(DISTINCT bm.bill_id)::int AS n
      FROM bill_mention_speakers bms
      JOIN bill_mentions bm ON bm.id = bms.bill_mention_id
      JOIN speakers sp ON sp.id = bms.speaker_id
      WHERE sp.member_id = ${memberId}
        AND bms.active
        AND bm.active
      GROUP BY 1
    ),
    sponsored AS (
      SELECT to_char(first_seen, 'YYYY-MM-DD') AS day, count(*)::int AS n
      FROM (
        SELECT min(bm.date) AS first_seen
        FROM bills b
        JOIN bill_mentions bm ON bm.bill_id = b.id AND bm.active
        WHERE b.sponsor_id = ${memberId}
        GROUP BY b.id
      ) firsts
      GROUP BY 1
    )
    SELECT day,
           coalesce(sp.n, 0)::int AS speeches,
           coalesce(d.n, 0)::int  AS bills_debated,
           coalesce(so.n, 0)::int AS bills_sponsored
    FROM speeches sp
    FULL JOIN debated d USING (day)
    FULL JOIN sponsored so USING (day)
    WHERE day IS NOT NULL
    ORDER BY day
  `;
    return rows as unknown as MemberActivityDay[];
  });
}

/** The topics a member spoke on most, for "Most interested in". */
export async function getMemberTopTopics(memberId: string, limit = 3) {
  return cached("members.getMemberTopTopics", { memberId, limit }, TTL.detail, async () => {
    return db<{ id: string; title: string; speeches: number }[]>`
    SELECT min(t.id::text)::uuid AS id, t.title, sum(ts.speech_count)::int AS speeches
    FROM topic_speakers ts
    JOIN topics t ON t.id = ts.topic_id
    JOIN speakers sp ON sp.id = ts.speaker_id
    WHERE sp.member_id = ${memberId}
      AND ts.active
      AND t.active
    GROUP BY t.title
    ORDER BY speeches DESC, t.title
    LIMIT ${limit}
  `;
  });
}

/** How many sittings a House has held, for "Spoke in 24 of 505 sittings". */
export async function getHouseSittingCount(house: string) {
  return cached("members.getHouseSittingCount", { house }, TTL.detail, async () => {
    const [r] = await db`SELECT count(*)::int AS count FROM sittings WHERE house = ${house}`;
    return r.count as number;
  });
}
