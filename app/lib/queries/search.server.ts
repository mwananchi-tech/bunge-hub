import { TTL, cached } from "~/lib/cache.server";
import { db } from "~/lib/db.server";

export type SearchResult = {
  type: "member" | "bill" | "topic";
  id: string;
  title: string;
  subtitle: string;
  urlPath: string;
  score: number;
  /** How many results of this type matched in total (the list itself is capped). */
  total: number;
};

/** Up to `perType` results for each type, so a busy type (topics) can't crowd out the others. */
export async function search(rawQuery: string, perType = 20): Promise<SearchResult[]> {
  // Every match below ignores case (pg_trgm, ILIKE, English text search), so
  // "Ruto" and "ruto " can share one cache entry.
  const query = rawQuery.trim().toLowerCase();
  if (query.length < 2) return [];
  return cached("search.search", { query, perType }, TTL.list, () => runSearch(query, perType));
}

async function runSearch(query: string, perType: number): Promise<SearchResult[]> {
  // Three branches unified by UNION ALL, each using a different matching strategy:
  // - Members: pg_trgm word_similarity for fuzzy name/constituency/county matching,
  //   plus an exact match on party initials ("ODM"). The
  //   %>> operator (word similarity threshold) drives the WHERE clause; greatest() across
  //   all similarity variants produces a comparable score.
  // - Bills: full-text search via websearch_to_tsquery with ILIKE fallback for short
  //   queries that don't produce valid tsquery tokens. ts_rank scores the results.
  // - Topics: same full-text + ILIKE approach as bills.
  // All three branches produce the same column shape. Bills and topics are ordered
  // newest first (last debate date, sitting date), with score breaking ties; members
  // have no date (recency is NULL) and stay ordered by score. Requires pg_trgm
  // extension for member matching.
  return db<SearchResult[]>`
    WITH results AS (
      SELECT 'member'::text                                                  AS type,
             m.id::text                                                      AS id,
             m.name                                                          AS title,
             coalesce(m.party_abbreviation, m.party, '') || ' · ' || coalesce(m.constituency, '') AS subtitle,
             '/members/' || m.id::text                                       AS url_path,
             greatest(
               word_similarity(${query}, m.name),
               similarity(${query}, m.name),
               word_similarity(${query}, coalesce(m.constituency, '')),
               similarity(${query}, coalesce(m.constituency, '')),
               word_similarity(${query}, coalesce(m.county, '')),
               similarity(${query}, coalesce(m.county, '')),
               CASE WHEN m.party_abbreviation ILIKE ${query.trim()} THEN 0.6 ELSE 0 END
             )::float AS score,
             NULL::date AS recency
      FROM members m
      WHERE m.name %>> ${query}
         OR m.name ILIKE ${"%" + query + "%"}
         OR m.constituency ILIKE ${"%" + query + "%"}
         OR m.county ILIKE ${"%" + query + "%"}
         -- Party initials ("ODM") match whole, so "DA" doesn't find UDA.
         OR m.party_abbreviation ILIKE ${query.trim()}

      UNION ALL

      SELECT 'bill'::text,
             b.id::text,
             b.name,
             coalesce(b.bill_number, b.year::text, '')
               || coalesce(' · last debated ' || to_char(last.date, 'DD Mon YYYY'), ''),
             '/bills/' || b.id::text,
             ts_rank(to_tsvector('english', b.name), websearch_to_tsquery('english', ${query}))::float,
             last.date
      FROM bills b
      LEFT JOIN LATERAL (
        SELECT max(bm.date)::date AS date
        FROM bill_mentions bm
        WHERE bm.bill_id = b.id AND bm.active
      ) last ON TRUE
      WHERE (to_tsvector('english', b.name) @@ websearch_to_tsquery('english', ${query})
         OR b.name ILIKE ${"%" + query + "%"}
         OR b.bill_number ILIKE ${"%" + query + "%"})
        -- Only bills a transcript still debates.
        AND last.date IS NOT NULL

      UNION ALL

      SELECT 'topic',
             t.id::text,
             t.title,
             t.section_type || ' · ' || to_char(s.date, 'DD Mon YYYY'),
             '/topics/' || t.id::text,
             ts_rank(to_tsvector('english', t.title), websearch_to_tsquery('english', ${query}))::float,
             s.date::date
      FROM topics t
      JOIN sittings s ON s.id = t.sitting_id
      WHERE t.active
        AND (to_tsvector('english', t.title) @@ websearch_to_tsquery('english', ${query})
         OR t.title ILIKE ${"%" + query + "%"})
    )
    SELECT type, id, title, subtitle, url_path, score, total
    FROM (
      SELECT r.*,
             row_number() OVER (
               PARTITION BY r.type ORDER BY r.recency DESC NULLS LAST, r.score DESC
             ) AS rank,
             count(*) OVER (PARTITION BY r.type)::int                      AS total
      FROM results r
    ) ranked
    WHERE rank <= ${perType}
    ORDER BY type, rank
  `;
}
