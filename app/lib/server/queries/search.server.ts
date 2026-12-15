import { MATCH_END, MATCH_START } from "~/lib/search-snippet";
import { TTL, cached } from "~/lib/server/cache.server";
import { db } from "~/lib/server/db.server";

export type SearchResult = {
  type: "member" | "bill" | "topic" | "report";
  id: string;
  title: string;
  subtitle: string;
  urlPath: string;
  score: number;
  /** How many results of this type matched in total (the list itself is capped). */
  total: number;
  /** Set when only the AI summary matched: a short excerpt around the match,
   *  with the matched words between MATCH_START and MATCH_END (search-snippet.ts). */
  snippet: string | null;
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
  // - Bills: English full-text search on the name, with an ILIKE fallback on the name
  //   and bill number for short queries that don't produce valid tsquery tokens, or
  //   a match in the AI summary (summary_search_vector, msingi migration 0036). The
  //   summary side is unstemmed ('simple'): stemmed, "housing" matches "House" in
  //   nearly every summary. A query of only stopwords ("the") skips the summary side,
  //   since 'simple' keeps stopwords and would match everything.
  // - Topics: the same, on the title and the AI summary.
  // - Reports: committee reports about a bill, on the title and msingi's AI summary of
  //   the report (#223). A result opens the bill's page, which shows the summary. Only
  //   a few hundred reports have a summary, so the summary vector is computed here
  //   rather than stored and indexed like the bills' and topics'.
  // All four branches produce the same column shape. A result whose name or title
  // matches (tier 0) comes before one only its summary matches (tier 1); within a
  // tier, bills and topics are newest first (last debate date, sitting date), with
  // score breaking ties. Members have no date and stay ordered by score. Summary-only
  // matches get a snippet, built only for the rows returned. Requires pg_trgm for
  // member matching.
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
             NULL::date AS recency,
             0 AS tier,
             NULL::text AS summary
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
             (ts_rank(to_tsvector('english', b.name), websearch_to_tsquery('english', ${query}))
               + 0.4 * ts_rank(b.summary_search_vector, websearch_to_tsquery('simple', ${query})))::float,
             last.date,
             CASE
               WHEN to_tsvector('english', b.name) @@ websearch_to_tsquery('english', ${query})
                 OR b.name ILIKE ${"%" + query + "%"}
                 OR b.bill_number ILIKE ${"%" + query + "%"}
               THEN 0 ELSE 1
             END,
             b.summary
      FROM bills b
      LEFT JOIN LATERAL (
        SELECT max(bm.date)::date AS date
        FROM bill_mentions bm
        WHERE bm.bill_id = b.id AND bm.active
      ) last ON TRUE
      WHERE (to_tsvector('english', b.name) @@ websearch_to_tsquery('english', ${query})
         OR (numnode(websearch_to_tsquery('english', ${query})) > 0
             AND b.summary_search_vector @@ websearch_to_tsquery('simple', ${query}))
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
             (ts_rank(to_tsvector('english', t.title), websearch_to_tsquery('english', ${query}))
               + 0.4 * ts_rank(t.summary_search_vector, websearch_to_tsquery('simple', ${query})))::float,
             s.date::date,
             CASE
               WHEN to_tsvector('english', t.title) @@ websearch_to_tsquery('english', ${query})
                 OR t.title ILIKE ${"%" + query + "%"}
               THEN 0 ELSE 1
             END,
             t.summary
      FROM topics t
      JOIN sittings s ON s.id = t.sitting_id
      WHERE t.active
        AND (to_tsvector('english', t.title) @@ websearch_to_tsquery('english', ${query})
         OR (numnode(websearch_to_tsquery('english', ${query})) > 0
             AND t.summary_search_vector @@ websearch_to_tsquery('simple', ${query}))
         OR t.title ILIKE ${"%" + query + "%"})

      UNION ALL

      SELECT 'report',
             r.id::text,
             r.title,
             c.name || coalesce(' · ' || to_char(r.uploaded_month, 'Mon YYYY'), ''),
             '/bills/' || r.bill_id::text,
             (ts_rank(to_tsvector('english', r.title), websearch_to_tsquery('english', ${query}))
               + 0.4 * ts_rank(to_tsvector('simple', coalesce(r.summary, '')),
                               websearch_to_tsquery('simple', ${query})))::float,
             r.uploaded_month::date,
             CASE
               WHEN to_tsvector('english', r.title) @@ websearch_to_tsquery('english', ${query})
                 OR r.title ILIKE ${"%" + query + "%"}
               THEN 0 ELSE 1
             END,
             r.summary
      FROM committee_reports r
      JOIN committees c ON c.id = r.committee_id
      WHERE r.active
        AND r.bill_id IS NOT NULL
        AND (to_tsvector('english', r.title) @@ websearch_to_tsquery('english', ${query})
         OR (numnode(websearch_to_tsquery('english', ${query})) > 0
             AND to_tsvector('simple', coalesce(r.summary, ''))
                 @@ websearch_to_tsquery('simple', ${query}))
         OR r.title ILIKE ${"%" + query + "%"})
    )
    SELECT type, id, title, subtitle, url_path, score, total,
           CASE WHEN tier = 1 THEN
             ts_headline(
               'simple',
               -- Summaries are markdown; drop its markup so the excerpt reads as text.
               regexp_replace(summary, '[#*_\`>|]+', '', 'g'),
               websearch_to_tsquery('simple', ${query}),
               ${`StartSel=${MATCH_START}, StopSel=${MATCH_END}, MaxWords=18, MinWords=8, MaxFragments=1, FragmentDelimiter=" … "`}
             )
           END AS snippet
    FROM (
      SELECT r.*,
             row_number() OVER (
               PARTITION BY r.type ORDER BY r.tier, r.recency DESC NULLS LAST, r.score DESC
             ) AS rank,
             count(*) OVER (PARTITION BY r.type)::int                      AS total
      FROM results r
    ) ranked
    WHERE rank <= ${perType}
    ORDER BY type, rank
  `;
}
