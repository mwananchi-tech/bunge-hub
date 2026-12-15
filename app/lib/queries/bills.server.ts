import type { BillStageKind, BillStageStep } from "~/lib/bill-stage";
import { TTL, cached } from "~/lib/cache.server";
import { db } from "~/lib/db.server";

export type BillSort = "recent" | "most-debated" | "most-speeches" | "name";

export type { BillStageKind, BillStageStep };

export type Bill = {
  id: string;
  name: string;
  billNumber: string | null;
  year: number | null;
  /** The House the bill started in, when the tracker or its number says. */
  house: string | null;
  sponsor: string | null;
  sponsorId: string | null;
  summary: string | null;
  summaryModel: string | null;
  trackerUrl: string | null;
  stage: string | null;
  stageKind: BillStageKind | null;
  stageDate: string | null;
  stageHistory: BillStageStep[] | null;
  /** The parliament.go.ke file mzalendo read the record from. */
  documentUrl: string | null;
  /** `bill` for the bill's own text, `tracker` for the Bills Tracker PDF. */
  documentKind: "bill" | "tracker" | null;
};

export type BillJourneySpeaker = {
  name: string;
  memberId: string | null;
  photo: string | null;
  party: string | null;
  speeches: number;
  summary: string | null;
  summaryModel: string | null;
};

export type BillJourneyItem = {
  id: string;
  date: string;
  house: string;
  stage: string | null;
  speechCount: number;
  sectionTitle: string;
  nodeSummary: string | null;
  nodeSummaryModel: string | null;
  sittingId: string;
  sittingUrl: string;
  sittingSourceBaseUrl: string | null;
  sessionType: string;
  speakers: BillJourneySpeaker[];
};

export async function listBills({
  q,
  sort = "recent",
  house,
  status,
  page = 1,
  limit = 40,
}: {
  q?: string;
  sort?: BillSort;
  house?: string;
  status?: BillStageKind;
  page?: number;
  limit?: number;
} = {}) {
  const offset = (page - 1) * limit;
  const searchFilter = billSearchFilter(q);
  const houseFilter = house ? db`AND bm.house = ${house}` : db``;
  const statusFilter = status ? db`AND b.stage_kind = ${status}` : db``;
  const orderBy =
    sort === "most-debated"
      ? db`ORDER BY count(DISTINCT bm.sitting_id) DESC NULLS LAST, b.name`
      : sort === "most-speeches"
        ? db`ORDER BY sum(bm.speech_count) DESC NULLS LAST, b.name`
        : sort === "name"
          ? db`ORDER BY b.name`
          : db`ORDER BY max(bm.date) DESC NULLS LAST, b.name`;
  return db`
    SELECT b.id, b.name, b.bill_number, b.year, b.sponsor,
           b.stage, b.stage_kind, b.stage_date,
           count(DISTINCT bm.sitting_id)::int              AS sittings,
           sum(bm.speech_count)::int                       AS speeches,
           max(bm.date)                                    AS last_activity,
           array_agg(DISTINCT bm.stage)
             FILTER (WHERE bm.stage IS NOT NULL)           AS stages
    FROM bills b
    -- A bill no transcript debates any more (a heading misread as a bill, or
    -- one only older re-ingests named) stays out of lists and counts. Its
    -- page still opens from a link.
    JOIN bill_mentions bm ON bm.bill_id = b.id AND bm.active
    WHERE TRUE
    ${searchFilter}
    ${houseFilter}
    ${statusFilter}
    GROUP BY b.id
    ${orderBy}
    LIMIT ${limit + 1} OFFSET ${offset}
  `;
}

export async function countBills({
  q,
  house,
  status,
}: { q?: string; house?: string; status?: BillStageKind } = {}) {
  const searchFilter = billSearchFilter(q);
  const houseFilter = house ? db`AND bm.house = ${house}` : db``;
  const statusFilter = status ? db`AND b.stage_kind = ${status}` : db``;
  const [r] = await db`
    SELECT count(DISTINCT b.id)::int AS n
    FROM bills b
    -- A bill no transcript debates any more (a heading misread as a bill, or
    -- one only older re-ingests named) stays out of lists and counts. Its
    -- page still opens from a link.
    JOIN bill_mentions bm ON bm.bill_id = b.id AND bm.active
    WHERE TRUE ${searchFilter} ${houseFilter} ${statusFilter}
  `;
  return r.n as number;
}

/** How many bills fall in each stage bucket, for the filter row. */
export async function countBillsByStage({ q, house }: { q?: string; house?: string } = {}): Promise<
  Partial<Record<BillStageKind, number>>
> {
  const searchFilter = billSearchFilter(q);
  const houseFilter = house ? db`AND bm.house = ${house}` : db``;
  const rows = await db<{ stageKind: BillStageKind | null; n: number }[]>`
    SELECT b.stage_kind, count(DISTINCT b.id)::int AS n
    FROM bills b
    -- A bill no transcript debates any more (a heading misread as a bill, or
    -- one only older re-ingests named) stays out of lists and counts. Its
    -- page still opens from a link.
    JOIN bill_mentions bm ON bm.bill_id = b.id AND bm.active
    WHERE b.stage_kind IS NOT NULL ${searchFilter} ${houseFilter}
    GROUP BY b.stage_kind
  `;
  const counts: Partial<Record<BillStageKind, number>> = {};
  for (const row of rows) {
    if (row.stageKind) counts[row.stageKind] = row.n;
  }
  return counts;
}

/** A bill matches `q` by its name, or by its AI summary (unstemmed, see search.server.ts). */
function billSearchFilter(q?: string) {
  return q
    ? db`AND (b.name ILIKE ${`%${q}%`}
           OR (numnode(websearch_to_tsquery('english', ${q})) > 0
               AND b.summary_search_vector @@ websearch_to_tsquery('simple', ${q})))`
    : db``;
}

export async function getBill(id: string) {
  const [bill] = await db<Bill[]>`
    -- Every column but summary_search_vector, which only search reads.
    SELECT b.id, b.name, b.bill_number, b.year, b.house, b.sponsor, b.updated_at,
           b.summary, b.summary_model, b.summary_input_hash, b.summary_prompt_version,
           b.summary_generated_at, b.summary_stale_at,
           b.tracker_url, b.stage, b.stage_kind, b.stage_date, b.stage_history, b.stage_checked_at,
           b.document_url, b.document_kind, b.document_checked_at,
           b.name_source, b.name_checked_at, b.news_checked_at,
           b.kenya_law_url, b.kenya_law_work, b.kenya_law_date,
           m.id AS sponsor_id
    FROM bills b
    LEFT JOIN members m ON m.id = b.sponsor_id
    WHERE b.id = ${id}
  `;
  return bill ?? null;
}

export async function getBillJourney(billId: string) {
  return cached("bills.getBillJourney", { billId }, TTL.detail, async () => {
    // The subquery pre-aggregates bill_mention_speakers by effective name before
    // json_agg to avoid inflated speaker counts. Without it, a member with multiple
    // speaker rows (name variants) appears multiple times in the speakers list.
    // max() picks the best available summary where one exists. The speakers'
    // contribution text is not selected: the page never shows it, and it made
    // a busy bill's journey hundreds of kilobytes.
    return db<BillJourneyItem[]>`
    SELECT bm.id, bm.date, bm.house, bm.stage, bm.speech_count,
           bm.section_title, bm.summary AS node_summary, bm.summary_model AS node_summary_model,
           s.id AS sitting_id, coalesce(source.source_url, s.url) AS sitting_url,
           source.base_url AS sitting_source_base_url, s.session_type,
           json_agg(
             json_build_object(
               'name',     spk.name,
                'memberId', spk.member_id,
               'photo',    spk.photo,
               'party',    spk.party,
               'speeches', spk.speeches,
               'summary',  spk.summary,
               'summaryModel', spk.summary_model
             )
             ORDER BY spk.speeches DESC
           ) AS speakers
    FROM bill_mentions bm
    JOIN sittings s ON s.id = bm.sitting_id
    LEFT JOIN LATERAL (
      SELECT ss.source_url, ds.base_url
      FROM sitting_sources ss
      JOIN data_sources ds ON ds.id = ss.data_source_id
      WHERE ss.sitting_id = s.id
      ORDER BY (ss.source_url = s.url) DESC, ss.last_seen_at DESC, ss.id
      LIMIT 1
    ) source ON TRUE
    JOIN (
      SELECT bms.bill_mention_id,
             coalesce(m.name, sp.name)              AS name,
              m.id                                   AS member_id,
             m.photo_url                            AS photo,
             m.party,
             sum(bms.speech_count)::int             AS speeches,
             max(bms.summary)                       AS summary,
             max(bms.summary_model)                 AS summary_model
      FROM bill_mention_speakers bms
      JOIN speakers sp ON sp.id = bms.speaker_id
      LEFT JOIN members m ON m.id = sp.member_id
      WHERE bms.active
      GROUP BY bms.bill_mention_id, coalesce(m.name, sp.name), m.id, m.photo_url, m.party
    ) spk ON spk.bill_mention_id = bm.id
    WHERE bm.bill_id = ${billId} AND bm.active
    GROUP BY bm.id, s.id, s.url, source.source_url, source.base_url, s.session_type
    ORDER BY bm.date, bm.stage NULLS LAST
  `;
  });
}

/** A committee report about a bill, with the committee that published it. */
export type BillReport = {
  id: string;
  title: string;
  url: string;
  uploadedMonth: Date | null;
  committeeId: string;
  committeeName: string;
};

/**
 * The committee reports msingi linked to this bill, newest first. An indexed
 * lookup on `committee_reports.bill_id`, so it is not cached.
 */
export async function getBillReports(billId: string) {
  return db<BillReport[]>`
    SELECT r.id, r.title, r.url, r.uploaded_month,
           c.id AS committee_id, c.name AS committee_name
    FROM committee_reports r
    JOIN committees c ON c.id = r.committee_id
    WHERE r.bill_id = ${billId} AND r.active
    ORDER BY r.uploaded_month DESC NULLS LAST, r.title
  `;
}
