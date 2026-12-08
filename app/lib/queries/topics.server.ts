import { TTL, cached } from "~/lib/cache.server";
import { db } from "~/lib/db.server";

const QS_TYPES = [
  "Questions And Statements",
  "Statements",
  "Statement",
  "Notice Of Motion",
  "Notices Of Motion",
  "Notices Of Motions",
];
const HEARING_TYPES = ["Communication From The Chair", "Communications From The Chair"];

const ALL_TYPES = [...QS_TYPES, ...HEARING_TYPES];

/** A topic matches `q` by its title, or by its AI summary (unstemmed, see search.server.ts). */
function topicSearchFilter(q?: string) {
  return q
    ? db`AND (t.title ILIKE ${`%${q}%`}
           OR (numnode(websearch_to_tsquery('english', ${q})) > 0
               AND t.summary_search_vector @@ websearch_to_tsquery('simple', ${q})))`
    : db``;
}

export async function listTopics({
  tab = "qs",
  q,
  house,
  sort = "recent",
  page = 1,
  limit = 40,
}: {
  tab?: "qs" | "hearings" | "";
  q?: string;
  house?: string;
  sort?: "recent" | "most-speeches";
  page?: number;
  limit?: number;
} = {}) {
  const types = tab === "hearings" ? HEARING_TYPES : tab === "" ? ALL_TYPES : QS_TYPES;
  const offset = (page - 1) * limit;
  const searchFilter = topicSearchFilter(q);
  const houseFilter = house ? db`AND s.house = ${house}` : db``;
  const orderBy =
    sort === "most-speeches" ? db`ORDER BY t.speech_count DESC` : db`ORDER BY s.date DESC`;
  return db`
    SELECT t.id, t.title, t.section_type, t.speech_count,
           s.date, s.house,
           count(DISTINCT ts.speaker_id)::int AS speakers
    FROM topics t
    JOIN sittings s ON s.id = t.sitting_id
     LEFT JOIN topic_speakers ts ON ts.topic_id = t.id AND ts.active
     WHERE t.section_type IN (SELECT unnest(${types}::text[]))
     AND t.active
    ${searchFilter}
    ${houseFilter}
    GROUP BY t.id, s.date, s.house
    ${orderBy}
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
}

export async function countTopics({
  tab = "qs",
  q,
  house,
}: { tab?: "qs" | "hearings" | ""; q?: string; house?: string } = {}) {
  return cached("topics.countTopics", { tab, q, house }, TTL.list, async () => {
    const types = tab === "hearings" ? HEARING_TYPES : tab === "" ? ALL_TYPES : QS_TYPES;
    const searchFilter = topicSearchFilter(q);
    const houseFilter = house ? db`AND s.house = ${house}` : db``;
    const [r] = await db`
    SELECT count(*)::int AS n
    FROM topics t
    JOIN sittings s ON s.id = t.sitting_id
    WHERE t.section_type IN (SELECT unnest(${types}::text[]))
    AND t.active
    ${searchFilter}
    ${houseFilter}
  `;
    return r.n as number;
  });
}

export async function getTopic(id: string) {
  const [topic] = await db`
    -- Every column but summary_search_vector, which only search reads.
    SELECT t.id, t.section_type, t.title, t.speech_count,
           t.summary, t.summary_model, t.summary_input_hash, t.summary_prompt_version,
           t.summary_generated_at, t.summary_stale_at,
           t.active, t.first_seen_at, t.last_seen_at, t.input_hash, t.news_checked_at,
           s.id AS sitting_id, s.date, s.house, s.session_type,
           coalesce(source.source_url, s.url) AS sitting_url
    FROM topics t
    JOIN sittings s ON s.id = t.sitting_id
    LEFT JOIN LATERAL (
      SELECT ss.source_url
      FROM sitting_sources ss
      WHERE ss.sitting_id = s.id
      ORDER BY (ss.source_url = s.url) DESC, ss.last_seen_at DESC, ss.id
      LIMIT 1
    ) source ON TRUE
    WHERE t.id = ${id} AND t.active
  `;
  return topic ?? null;
}

export async function getTopicSpeakers(topicId: string) {
  return db`
    SELECT coalesce(m.name, sp.name)              AS name,
           m.id AS member_id, m.photo_url, m.party, m.constituency,
           sum(ts.speech_count)::int              AS speech_count,
           max(ts.summary)                        AS summary,
           max(ts.summary_model)                  AS summary_model
    FROM topic_speakers ts
    JOIN topics t ON t.id = ts.topic_id AND t.active
    JOIN speakers sp ON sp.id = ts.speaker_id
    LEFT JOIN members m ON m.id = sp.member_id
    WHERE ts.topic_id = ${topicId} AND ts.active
    GROUP BY coalesce(m.name, sp.name), m.id, m.photo_url, m.party, m.constituency
    ORDER BY sum(ts.speech_count) DESC
  `;
}
