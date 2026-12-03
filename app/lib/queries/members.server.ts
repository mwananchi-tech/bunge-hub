import { TTL, cached } from "~/lib/cache.server";
import { db } from "~/lib/db.server";

export type MemberSort = "name" | "most-active" | "least-active" | "most-sponsored";
export type MemberType = "elected" | "nominated" | "woman-rep";

export async function getCommitteesByHouse(house?: string) {
  return cached("members.getCommitteesByHouse", { house }, TTL.list, async () => {
    const houseFilter = house ? db`AND m.house = ${house}` : db``;
    // committees is stored as a JSONB array of raw strings scraped from mzalendo,
    // e.g. ["A member of the Education committee.", "The Chair of the Finance committee."]
    // jsonb_array_elements_text implicitly lateral-joins each member to their
    // committees array, producing one row per (member, committee) pair.
    // normalize_committee strips the surrounding noise ("A member of the", "The Chair of",
    // trailing "committee.") into a canonical name
    return db`
    SELECT normalize_committee(c) AS name, count(DISTINCT m.id)::int AS members
    FROM members m, jsonb_array_elements_text(m.committees) AS c
    WHERE m.parliament = '13th-parliament'
      AND m.committees IS NOT NULL
    ${houseFilter}
    GROUP BY normalize_committee(c)
    HAVING normalize_committee(c) <> ''
    ORDER BY members DESC, normalize_committee(c)
  `;
  });
}

export async function countMembers({
  house,
  q,
  committee,
  memberType,
}: { house?: string; q?: string; committee?: string; memberType?: MemberType } = {}) {
  return cached("members.countMembers", { house, q, committee, memberType }, TTL.list, async () => {
    const houseFilter = house ? db`AND m.house = ${house}` : db``;
    const searchFilter = q
      ? db`AND (m.name ILIKE ${"%" + q + "%"} OR m.party ILIKE ${"%" + q + "%"} OR m.constituency ILIKE ${"%" + q + "%"} OR m.county ILIKE ${"%" + q + "%"})`
      : db``;
    const committeeFilter = committee
      ? db`AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(m.committees) AS c WHERE normalize_committee(c) = ${committee})`
      : db``;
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
    ${houseFilter} ${searchFilter} ${committeeFilter} ${typeFilter}
  `;
    return r.n as number;
  });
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
      m.county       ILIKE ${"%" + q + "%"}
    )
  `
        : db``;
      const committeeFilter = committee
        ? db`
    AND EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(m.committees) AS c
      WHERE normalize_committee(c) = ${committee}
    )
  `
        : db``;
      const orderBy =
        sort === "most-active"
          ? db`ORDER BY total_speeches DESC NULLS LAST, m.name`
          : sort === "least-active"
            ? db`ORDER BY total_speeches ASC  NULLS LAST, m.name`
            : sort === "most-sponsored"
              ? db`ORDER BY bills_sponsored DESC NULLS LAST, m.name`
              : db`ORDER BY m.name`;

      // bills_sponsored uses a correlated subquery rather than a LEFT JOIN to avoid
      // multiplying sitting_speakers rows. Joining bills directly inflates speech counts
      // because each bill adds rows to the aggregate.
      return db`
    SELECT m.id, m.name, m.photo_url, m.party, m.house, m.constituency, m.county,
           m.role, m.speeches_total, m.bills_total, m.standing_end,
           coalesce(sum(ss.speech_count), 0)::int                     AS total_speeches,
           (SELECT count(*) FROM bills b WHERE b.sponsor_id = m.id)::int AS bills_sponsored
    FROM members m
    LEFT JOIN speakers sp ON sp.member_id = m.id
    LEFT JOIN sitting_speakers ss ON ss.speaker_id = sp.id AND ss.active
    WHERE m.parliament = '13th-parliament'
    ${houseFilter}
    ${typeFilter}
    ${searchFilter}
    ${committeeFilter}
    GROUP BY m.id
    ${orderBy}
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
    }
  );
}

export async function getMemberById(id: string) {
  return cached("members.getMemberById", { id }, TTL.detail, async () => {
    const [m] = await db`
    SELECT m.id, m.name, m.photo_url, m.party, m.house, m.constituency, m.county,
           m.biography, m.positions, m.committees,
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
  });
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

export async function getMemberBills(memberId: string, page = 1, limit = 20) {
  return cached("members.getMemberBills", { memberId, page, limit }, TTL.detail, async () => {
    const offset = (page - 1) * limit;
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
    GROUP BY b.id
    ORDER BY last_seen DESC, speeches DESC
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
  });
}

export async function getMemberTopics(memberId: string, page = 1, limit = 30) {
  return cached("members.getMemberTopics", { memberId, page, limit }, TTL.detail, async () => {
    const offset = (page - 1) * limit;
    // GROUP BY (title, section_type, date, house) rather than topic id to collapse two
    // classes of duplicates at read time without touching the underlying data:
    // 1. A member may have multiple speaker rows (name variants) all linked to the same topic.
    // 2. mzalendo occasionally publishes the same sitting under two different URLs, producing
    //    two topic records with identical content but different UUIDs. min(t.id::text)::uuid
    //    picks one canonical id for navigation; max() picks the best available summary.
    return db`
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
    GROUP BY t.title, t.section_type, s.date, s.house
    ORDER BY s.date DESC
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
  });
}

export async function getMemberSponsoredBills(memberId: string) {
  return cached("members.getMemberSponsoredBills", { memberId }, TTL.detail, async () => {
    return db`
    SELECT b.id, b.name, b.bill_number, b.year,
           count(DISTINCT bm.sitting_id)::int  AS sittings,
           array_agg(DISTINCT bm.stage)
             FILTER (WHERE bm.stage IS NOT NULL) AS stages,
           min(bm.date) AS first_seen,
           max(bm.date) AS last_seen
    FROM bills b
    LEFT JOIN bill_mentions bm ON bm.bill_id = b.id AND bm.active
    WHERE b.sponsor_id = ${memberId}
    GROUP BY b.id
    ORDER BY max(bm.date) DESC NULLS LAST, b.name
  `;
  });
}

export async function getMemberBillCount(memberId: string) {
  return cached("members.getMemberBillCount", { memberId }, TTL.detail, async () => {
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
  });
}

export async function getMemberTopicCount(memberId: string) {
  return cached("members.getMemberTopicCount", { memberId }, TTL.detail, async () => {
    const [r] = await db`
    SELECT count(*)::int AS count
    FROM topic_speakers ts
    JOIN topics t ON t.id = ts.topic_id
    JOIN speakers sp ON sp.id = ts.speaker_id
    WHERE sp.member_id = ${memberId}
      AND ts.active
      AND t.active
  `;
    return r.count as number;
  });
}

export async function getMemberStats(memberId: string) {
  return cached("members.getMemberStats", { memberId }, TTL.detail, async () => {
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
  });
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
  billsCount: number;
  topicsCount: number;
};

/** All serving members of the current parliament; the members map groups
 *  these client-side. Members whose service ended are excluded so county
 *  counts reflect who represents the seat now. bills_count and
 *  topics_count mirror getMemberBillCount / getMemberTopicCount so the
 *  map's numbers match member profiles. */
export async function listMembersWithCounty() {
  return cached("members.listMembersWithCounty", null, TTL.list, async () => {
    return db<MapMember[]>`
    SELECT m.id, m.name, m.photo_url, m.party, m.house, m.role,
           m.constituency, m.county, m.standing_end,
           (SELECT count(DISTINCT b.id)
              FROM bill_mention_speakers bms
              JOIN bill_mentions bm ON bm.id = bms.bill_mention_id
              JOIN bills b ON b.id = bm.bill_id
              JOIN speakers sp ON sp.id = bms.speaker_id
             WHERE sp.member_id = m.id
               AND bms.active
               AND bm.active)::int AS bills_count,
           (SELECT count(*)
              FROM topic_speakers ts
              JOIN topics t ON t.id = ts.topic_id
              JOIN speakers sp ON sp.id = ts.speaker_id
             WHERE sp.member_id = m.id
               AND ts.active
               AND t.active)::int AS topics_count
    FROM members m
    WHERE m.parliament = '13th-parliament'
      AND m.standing_end IS NULL
    ORDER BY m.name
  `;
  });
}
