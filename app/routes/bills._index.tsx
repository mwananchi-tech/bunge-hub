import { Link } from "react-router";

import { BillStageBadge } from "~/components/BillStageBadge";
import { HouseFilter } from "~/components/HouseFilter";
import { ParliamentInfo } from "~/components/ParliamentInfo";
import { ButtonLink } from "~/components/ui/Button";
import { Pagination } from "~/components/ui/Pagination";
import {
  BILL_STAGE_KINDS,
  BILL_STAGE_LABELS,
  type BillStageKind,
  isBillStageKind,
} from "~/lib/bill-stage";
import { type House, parseHouse } from "~/lib/house";
import { fromParam } from "~/lib/navigation";
import {
  type BillSort,
  countBills,
  countBillsByStage,
  listBills,
} from "~/lib/queries/bills.server";

import type { Route } from "./+types/bills._index";

const LIMIT = 40;
const STAGES_ORDER = [
  "First Reading",
  "Second Reading",
  "Committee Stage",
  "Report Stage",
  "Third Reading",
  "Mediation Approval",
  "Presidential Reservations",
  "Publication Period Reduction",
];

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? undefined;
  const sort = (url.searchParams.get("sort") ?? "recent") as BillSort;
  const statusParam = url.searchParams.get("status");
  const status = isBillStageKind(statusParam) ? statusParam : undefined;
  // A bill counts in a House when it was debated there, so one debated in both
  // shows under each. Counts and stage chips follow the House too.
  const house = parseHouse(url.searchParams.get("house"));
  const page = Number(url.searchParams.get("page") ?? 1);
  const [rows, total, allTotal, stageCounts] = await Promise.all([
    listBills({ q, sort, house, status, page, limit: LIMIT }),
    countBills({ q, house, status }),
    status ? countBills({ q, house }) : Promise.resolve(0),
    countBillsByStage({ q, house }),
  ]);
  const hasMore = rows.length > LIMIT;
  const totalPages = Math.ceil(total / LIMIT);
  return {
    bills: rows.slice(0, LIMIT),
    q,
    sort,
    house,
    status,
    page,
    hasMore,
    totalPages,
    total,
    allTotal: status ? allTotal : total,
    stageCounts,
    searchStr: url.searchParams.toString(),
  };
}

export function meta() {
  const description =
    "Browse all bills tabled in Kenya's 13th Parliament. Search by name, track legislative stages, and read AI-generated summaries of each debate.";
  return [
    { title: "Bills | Bunge Hub" },
    { name: "description", content: description },
    { property: "og:title", content: "Bills | Bunge Hub" },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: "https://bunge-hub.mwananchi.tech/bills" },
  ];
}

export default function BillsIndex({ loaderData }: Route.ComponentProps) {
  const {
    bills,
    status,
    page,
    hasMore,
    totalPages,
    searchStr,
    total,
    allTotal,
    stageCounts,
    q,
    sort,
    house,
  } = loaderData;

  const statusHref = (next: BillStageKind | null) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (sort && sort !== "recent") params.set("sort", sort);
    if (house) params.set("house", house);
    if (next) params.set("status", next);
    const query = params.toString();
    return query ? `/bills?${query}` : "/bills";
  };

  // A new House keeps the search and sort but starts over on stage and page:
  // the stage may have no bills in that House, and its chip would be gone.
  const houseHref = (next: House | undefined) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (sort && sort !== "recent") params.set("sort", sort);
    if (next) params.set("house", next);
    const query = params.toString();
    return query ? `/bills?${query}` : "/bills";
  };

  const buckets = BILL_STAGE_KINDS.filter((kind) => (stageCounts[kind] ?? 0) > 0);

  return (
    <div className="page-frame py-12">
      <div className="mb-8">
        <div className="mb-1 flex items-center gap-1">
          <h1 className="font-serif text-3xl">Bills</h1>
          <ParliamentInfo topic="bills" />
        </div>
        <p className="text-sm text-muted">
          Legislative tracker · 13th Parliament · {house && `${house} · `}
          <span className="tabular-nums">{total.toLocaleString()}</span>{" "}
          {status ? BILL_STAGE_LABELS[status].toLowerCase() : "bills"}
        </p>
      </div>

      <HouseFilter house={house} hrefFor={houseHref} className="mb-4" />

      <div
        className="mb-6 flex flex-wrap gap-2"
        role="group"
        aria-label="Filter by where the bill stands"
      >
        <ButtonLink
          to={statusHref(null)}
          size="sm"
          variant={status ? "outlined" : "filled"}
          aria-current={status ? undefined : "page"}
        >
          All bills <span className="tabular-nums opacity-70">{allTotal.toLocaleString()}</span>
        </ButtonLink>
        {buckets.map((kind) => (
          <ButtonLink
            key={kind}
            to={statusHref(kind)}
            size="sm"
            variant={status === kind ? "filled" : "outlined"}
            aria-current={status === kind ? "page" : undefined}
          >
            {BILL_STAGE_LABELS[kind]}{" "}
            <span className="tabular-nums opacity-70">{stageCounts[kind]?.toLocaleString()}</span>
          </ButtonLink>
        ))}
      </div>

      <div className="divide-y divide-border">
        {bills.length === 0 && (
          <p className="py-10 text-center text-sm text-muted">
            {status ? `No bills ${BILL_STAGE_LABELS[status].toLowerCase()}.` : "No bills found."}
          </p>
        )}
        {bills.map((b: any) => {
          const stages: string[] = (b.stages ?? [])
            .filter(Boolean)
            .sort((a: string, z: string) => STAGES_ORDER.indexOf(a) - STAGES_ORDER.indexOf(z));
          return (
            <Link
              key={b.id}
              to={`/bills/${b.id}${fromParam("/bills", searchStr)}`}
              className="flex items-start gap-4 py-5 group"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium group-hover:underline leading-snug text-accent">
                  {b.name}
                </div>
                <div className="text-xs mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
                  {b.billNumber && <span>{b.billNumber}</span>}
                  {b.year && (
                    <>
                      <span>·</span>
                      <span>{b.year}</span>
                    </>
                  )}
                  {b.sponsor && (
                    <>
                      <span>·</span>
                      <span className="truncate max-w-xs">{b.sponsor}</span>
                    </>
                  )}
                </div>
                {(b.stageKind || stages.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    {b.stageKind && (
                      <BillStageBadge kind={b.stageKind} stage={b.stage} date={b.stageDate} />
                    )}
                    {stages.map((s) => (
                      <span
                        key={s}
                        className="text-xs px-1.5 py-0.5 rounded-control bg-surface border border-border text-muted"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="shrink-0 text-right min-w-[60px]">
                {sort === "most-speeches" ? (
                  <>
                    <div className="text-sm font-semibold">
                      {Number(b.speeches ?? 0).toLocaleString()}
                    </div>
                    <div className="text-xs" style={{ color: "var(--color-muted)" }}>
                      speeches
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-sm font-semibold">{b.sittings ?? 0}</div>
                    <div className="text-xs" style={{ color: "var(--color-muted)" }}>
                      sittings
                    </div>
                  </>
                )}
              </div>
            </Link>
          );
        })}
      </div>

      <Pagination page={page} hasMore={hasMore} totalPages={totalPages} searchStr={searchStr} />
    </div>
  );
}
