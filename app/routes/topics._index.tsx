import { Link } from "react-router";

import { ParliamentInfo } from "~/components/ParliamentInfo";
import { ButtonLink } from "~/components/ui/Button";
import { Pagination } from "~/components/ui/Pagination";
import { fromParam } from "~/lib/navigation";
import { countTopics, listTopics } from "~/lib/queries/topics.server";

import type { Route } from "./+types/topics._index";

const LIMIT = 40;

/* Topics only come from these two Houses (joint sittings have none). Any other
 * ?house= value counts as All, so it can't add cache keys or empty pages. */
const HOUSES = [
  { value: "", label: "All" },
  { value: "National Assembly", label: "National Assembly" },
  { value: "Senate", label: "Senate" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const tab = (url.searchParams.get("tab") ?? "") as "qs" | "hearings" | "";
  const q = url.searchParams.get("q") ?? undefined;
  const houseParam = url.searchParams.get("house") ?? "";
  const house = HOUSES.some((h) => h.value && h.value === houseParam) ? houseParam : undefined;
  const sort = (url.searchParams.get("sort") ?? "recent") as "recent" | "most-speeches";
  const page = Number(url.searchParams.get("page") ?? 1);
  const [rows, total] = await Promise.all([
    listTopics({ tab, q, house, sort, page, limit: LIMIT }),
    countTopics({ tab, q, house }),
  ]);
  const hasMore = rows.length > LIMIT;
  const totalPages = Math.ceil(total / LIMIT);
  return {
    topics: rows.slice(0, LIMIT),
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
  function houseUrl(value: string) {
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
        <p className="text-sm" style={{ color: "var(--color-muted)" }}>
          Questions, statements, and hearings · 13th Parliament
        </p>
      </div>

      <div className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-12 text-xs font-medium uppercase tracking-widest text-muted">House</span>
        <div className="flex flex-wrap gap-1">
          {HOUSES.map((h) => {
            const active = (house ?? "") === h.value;
            return (
              <ButtonLink
                key={h.value}
                to={houseUrl(h.value)}
                variant={active ? "filled" : "outlined"}
                aria-current={active ? "page" : undefined}
                preventScrollReset
              >
                {h.label}
              </ButtonLink>
            );
          })}
        </div>
      </div>

      {topics.length === 0 ? (
        <p style={{ color: "var(--color-muted)" }}>No topics found.</p>
      ) : (
        <div className="divide-y divide-border">
          {topics.map((t: any) => (
            <Link
              key={t.id}
              to={`/topics/${t.id}${fromParam("/topics", searchStr)}`}
              className="flex items-start gap-4 py-4 group"
            >
              <div className="flex-1 min-w-0">
                <div
                  className="text-sm font-medium group-hover:underline"
                  style={{ color: "var(--color-accent)" }}
                >
                  {t.title}
                </div>
                <div
                  className="text-xs mt-0.5 flex items-center gap-2"
                  style={{ color: "var(--color-muted)" }}
                >
                  <span>{t.sectionType}</span>
                  <span>·</span>
                  <span>
                    {new Date(t.date).toLocaleDateString("en-KE", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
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
                <div className="text-xs" style={{ color: "var(--color-muted)" }}>
                  speeches
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Pagination page={page} hasMore={hasMore} totalPages={totalPages} searchStr={searchStr} />
    </div>
  );
}
