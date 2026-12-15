import { TTL, cached } from "~/lib/server/cache.server";
import { db } from "~/lib/server/db.server";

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

type TopicTab = "qs" | "hearings" | "";
type TopicFilters = { tab?: TopicTab; q?: string; house?: string };

/** The WHERE conditions a topic list and its count share. The tab picks the
 *  section types; a topic matches `q` by its title, or by its AI summary
 *  (unstemmed, see search.server.ts). */
function topicFilters({ tab = "qs", q, house }: TopicFilters) {
  const types = tab === "hearings" ? HEARING_TYPES : tab === "" ? ALL_TYPES : QS_TYPES;
  const search = q
    ? db`AND (t.title ILIKE ${`%${q}%`}
           OR (numnode(websearch_to_tsquery('english', ${q})) > 0
               AND t.summary_search_vector @@ websearch_to_tsquery('simple', ${q})))`
    : db``;
  const inHouse = house ? db`AND s.house = ${house}` : db``;
  return db`t.section_type IN (SELECT unnest(${types}::text[])) AND t.active ${search} ${inHouse}`;
}

export async function listTopics({
  tab = "qs",
  q,
  house,
  sort = "recent",
  page = 1,
  limit = 40,
}: {
  tab?: TopicTab;
  q?: string;
  house?: string;
  sort?: "recent" | "most-speeches";
  page?: number;
  limit?: number;
} = {}) {
  const offset = (page - 1) * limit;
  const orderBy =
    sort === "most-speeches" ? db`ORDER BY t.speech_count DESC` : db`ORDER BY s.date DESC`;
  return db`
    SELECT t.id, t.title, t.section_type, t.speech_count,
           s.date, s.house,
           count(DISTINCT ts.speaker_id)::int AS speakers
    FROM topics t
    JOIN sittings s ON s.id = t.sitting_id
    LEFT JOIN topic_speakers ts ON ts.topic_id = t.id AND ts.active
    WHERE ${topicFilters({ tab, q, house })}
    GROUP BY t.id, s.date, s.house
    ${orderBy}
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
}

export async function countTopics({ tab = "qs", q, house }: TopicFilters = {}) {
  return cached("topics.countTopics", { tab, q, house }, TTL.list, async () => {
    const [r] = await db`
    SELECT count(*)::int AS n
    FROM topics t
    JOIN sittings s ON s.id = t.sitting_id
    WHERE ${topicFilters({ tab, q, house })}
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
