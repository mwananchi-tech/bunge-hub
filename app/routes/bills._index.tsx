import { Link } from "react-router";

import { BillStepper } from "~/components/BillStepper";
import { EmailViewsLink } from "~/components/EmailViewsLink";
import { HouseFilter } from "~/components/HouseFilter";
import { MovedBy } from "~/components/MovedBy";
import { ParliamentInfo } from "~/components/ParliamentInfo";
import { ButtonLink } from "~/components/ui/Button";
import { Pagination } from "~/components/ui/Pagination";
import {
  BILL_STAGE_KINDS,
  BILL_STAGE_LABELS,
  type BillStageKind,
  isBillStageKind,
} from "~/lib/bill-stage";
import { billViewsEmail } from "~/lib/bill-views";
import { formatCount } from "~/lib/format";
import { type House, parseHouse } from "~/lib/house";
import { fromParam } from "~/lib/navigation";
import { listPage, pageParam } from "~/lib/route-params";
import {
  type Bill,
  type BillSort,
  countBills,
  countBillsByStage,
  listBills,
} from "~/lib/server/queries/bills.server";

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
  const page = pageParam(url);
  const [rows, total, allTotal, stageCounts] = await Promise.all([
    listBills({ q, sort, house, status, page, limit: LIMIT }),
    countBills({ q, house, status }),
    status ? countBills({ q, house }) : Promise.resolve(0),
    countBillsByStage({ q, house }),
  ]);
  const { items, hasMore, totalPages } = listPage(rows, LIMIT, total);
  return {
    bills: items,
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
          <span className="tabular-nums">{formatCount(total)}</span>{" "}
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
          All bills <span className="tabular-nums opacity-70">{formatCount(allTotal)}</span>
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
            <span className="tabular-nums opacity-70">
              {stageCounts[kind] !== undefined && formatCount(stageCounts[kind])}
            </span>
          </ButtonLink>
        ))}
      </div>

      <div className="divide-y divide-border">
        {bills.length === 0 && (
          <p className="py-10 text-center text-sm text-muted">
            {status ? `No bills ${BILL_STAGE_LABELS[status].toLowerCase()}.` : "No bills found."}
          </p>
        )}
        {bills.map((b) => {
          const stages: string[] = (b.stages ?? [])
            .filter(Boolean)
            .sort((a: string, z: string) => STAGES_ORDER.indexOf(a) - STAGES_ORDER.indexOf(z));
          // The number usually ends in the year already ("Bill No. 42 of 2026")
          const year = b.year && !b.billNumber?.includes(String(b.year)) ? b.year : null;
          const views = billViewsEmail(b as Bill);
          return (
            <div key={b.id} className="group relative flex items-start gap-4 py-4">
              <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                <div>
                  {/* after:inset-0 makes the whole row open the bill */}
                  <Link
                    to={`/bills/${b.id}${fromParam("/bills", searchStr)}`}
                    className="block text-sm font-medium leading-snug text-accent after:absolute after:inset-0 group-hover:underline"
                  >
                    {b.name}
                  </Link>
                  <div className="mt-1 flex flex-col gap-1 text-xs text-muted">
                    {(b.billNumber || year) && (
                      <span>{[b.billNumber, year].filter(Boolean).join(" · ")}</span>
                    )}
                    {b.sponsor && <MovedBy name={b.sponsor} />}
                  </div>
                </div>
                <BillStepper bill={b as Bill} variant="row" />
                {/* Not in the tracker: the debates are all we know of where it got to */}
                {!b.stage && stages.length > 0 && (
                  <p className="text-xs text-muted">Debated at: {stages.join(", ")}</p>
                )}
                {views && (
                  <div className="relative z-10">
                    <EmailViewsLink views={views} />
                  </div>
                )}
              </div>
              <div className="shrink-0 text-right min-w-16">
                {sort === "most-speeches" ? (
                  <>
                    <div className="text-sm font-semibold">{formatCount(b.speeches ?? 0)}</div>
                    <div className="text-xs text-muted">speeches</div>
                  </>
                ) : (
                  <>
                    <div className="text-sm font-semibold">{b.sittings ?? 0}</div>
                    <div className="text-xs text-muted">sittings</div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Pagination page={page} hasMore={hasMore} totalPages={totalPages} searchStr={searchStr} />
    </div>
  );
}
