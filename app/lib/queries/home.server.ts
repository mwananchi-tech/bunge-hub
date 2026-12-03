import { TTL, cached } from "~/lib/cache.server";
import { db } from "~/lib/db.server";

export async function getHomeStats() {
  return cached("home.getHomeStats", null, TTL.list, async () => {
    const [counts] = await db`
    SELECT
      (SELECT count(*) FROM sittings)::int                               AS sittings,
      (SELECT count(*) FROM members)::int                                AS members,
      (SELECT count(*) FROM members
        WHERE parliament = '13th-parliament' AND house = 'National Assembly')::int AS mps,
      (SELECT count(*) FROM members
        WHERE parliament = '13th-parliament' AND house = 'Senate')::int  AS senators,
      (SELECT count(*) FROM bills)::int                                  AS bills,
      (SELECT count(*) FROM topics WHERE active)::int                    AS topics
  `;
    return counts;
  });
}

export async function getTopMembersByHouse(house: string, limit = 8) {
  return cached("home.getTopMembersByHouse", { house, limit }, TTL.list, async () => {
    return db`
    SELECT m.id, m.name, m.photo_url, m.party, m.house, m.constituency,
           coalesce(sum(ss.speech_count), 0)::int AS speeches
    FROM members m
    LEFT JOIN speakers sp ON sp.member_id = m.id
    LEFT JOIN sitting_speakers ss ON ss.speaker_id = sp.id AND ss.active
    WHERE m.house = ${house}
      AND m.parliament = '13th-parliament'
      AND coalesce(m.role, '') NOT ILIKE '%speaker%'
      AND coalesce(m.constituency, '') NOT ILIKE '%speaker%'
    GROUP BY m.id
    ORDER BY speeches DESC
    LIMIT ${limit}
  `;
  });
}

/** Bills by their latest debate, newest first, with that debate's date and House. */
export async function getRecentBills(limit = 5) {
  return cached("home.getRecentBills", { limit }, TTL.list, async () => {
    return db`
      SELECT b.id, b.name, last.date, last.house
      FROM bills b
      JOIN LATERAL (
        SELECT bm.date, bm.house
        FROM bill_mentions bm
        WHERE bm.bill_id = b.id AND bm.active
        ORDER BY bm.date DESC
        LIMIT 1
      ) last ON TRUE
      ORDER BY last.date DESC, b.name
      LIMIT ${limit}
    `;
  });
}

export async function getRecentTopics(limit = 8) {
  return cached("home.getRecentTopics", { limit }, TTL.list, async () => {
    return db`
    SELECT t.id, t.title, t.section_type, t.speech_count, s.date, s.house
    FROM topics t
    JOIN sittings s ON s.id = t.sitting_id
    WHERE t.section_type IN (
      SELECT unnest(ARRAY[
        'Questions And Statements', 'Statements', 'Statement',
        'Notice Of Motion', 'Notices Of Motion', 'Notices Of Motions',
        'Communication From The Chair', 'Communications From The Chair'
      ]::text[])
    )
      AND t.active
    ORDER BY s.date DESC, t.speech_count DESC
    LIMIT ${limit}
  `;
  });
}

export async function getRecentSittings(limit = 5) {
  return cached("home.getRecentSittings", { limit }, TTL.list, async () => {
    return db`
    SELECT id, date, house, session_type
    FROM sittings
    ORDER BY date DESC
    LIMIT ${limit}
  `;
  });
}
