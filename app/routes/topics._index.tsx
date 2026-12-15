import { Link } from "react-router";

import { HouseFilter } from "~/components/HouseFilter";
import { ParliamentInfo } from "~/components/ParliamentInfo";
import { Pagination } from "~/components/ui/Pagination";
import { formatDate } from "~/lib/format";
import { type House, parseHouse } from "~/lib/house";
import { fromParam } from "~/lib/navigation";
import { listPage, pageParam } from "~/lib/route-params";
import { countTopics, listTopics } from "~/lib/server/queries/topics.server";

import type { Route } from "./+types/topics._index";

const LIMIT = 40;

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const tab = (url.searchParams.get("tab") ?? "") as "qs" | "hearings" | "";
  const q = url.searchParams.get("q") ?? undefined;
  const house = parseHouse(url.searchParams.get("house"));
  const sort = (url.searchParams.get("sort") ?? "recent") as "recent" | "most-speeches";
  const page = pageParam(url);
  const [rows, total] = await Promise.all([
    listTopics({ tab, q, house, sort, page, limit: LIMIT }),
    countTopics({ tab, q, house }),
  ]);
  const { items, hasMore, totalPages } = listPage(rows, LIMIT, total);
  return {
    topics: items,
    tab,
    q,
    house,
    sort,
    page,
    hasMore,
    totalPages,
    searchStr: url.searchParams.toString(),
  };
}

export function meta() {
  const description =
    "Browse questions, statements, motions, and other topics debated in Kenya's 13th Parliament. Filter by house and type, sorted by date or speech count.";
  return [
    { title: "Topics | Bunge Hub" },
    { name: "description", content: description },
    { property: "og:title", content: "Topics | Bunge Hub" },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: "https://bunge-hub.mwananchi.tech/topics" },
  ];
}

export default function TopicsIndex({ loaderData }: Route.ComponentProps) {
  const { topics, house, page, hasMore, totalPages, searchStr } = loaderData;

  // Keep the other filters, drop the page: a new House starts at page 1.
  function houseUrl(value: House | undefined) {
    const p = new URLSearchParams(searchStr);
    p.delete("page");
    if (value) p.set("house", value);
    else p.delete("house");
    const qs = p.toString();
    return qs ? `?${qs}` : "/topics";
  }

  return (
    <div className="page-frame py-12">
      <div className="mb-8">
        <div className="mb-1 flex items-center gap-1">
          <h1 className="font-serif text-3xl">Topics</h1>
          <ParliamentInfo topic="topics" />
        </div>
        <p className="text-sm text-muted">Questions, statements, and hearings · 13th Parliament</p>
      </div>

      <HouseFilter house={house} hrefFor={houseUrl} className="mb-8" />

      {topics.length === 0 ? (
        <p className="text-muted">No topics found.</p>
      ) : (
        <div className="divide-y divide-border">
          {topics.map((t) => (
            <Link
              key={t.id}
              to={`/topics/${t.id}${fromParam("/topics", searchStr)}`}
              className="flex items-start gap-4 py-4 group"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium group-hover:underline text-accent">
                  {t.title}
                </div>
                <div className="text-xs mt-0.5 flex items-center gap-2 text-muted">
                  <span>{t.sectionType}</span>
                  <span>·</span>
                  <span>{formatDate(t.date)}</span>
                  <span>·</span>
                  <span>{t.house}</span>
                  {t.speakers > 0 && (
                    <>
                      <span>·</span>
                      <span>{t.speakers} speakers</span>
                    </>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-sm font-semibold">{t.speechCount}</div>
                <div className="text-xs text-muted">speeches</div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Pagination page={page} hasMore={hasMore} totalPages={totalPages} searchStr={searchStr} />
    </div>
  );
}
