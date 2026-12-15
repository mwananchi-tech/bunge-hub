import { useState } from "react";
import { Link } from "react-router";

import { reportMonth } from "~/components/CommitteeSheet";
import { ModelBadge } from "~/components/ModelBadge";
import { Button } from "~/components/ui/Button";
import { MarkdownContent } from "~/components/ui/MarkdownContent";
import type { BillReport } from "~/lib/server/queries/bills.server";

const INITIAL = 4;

/**
 * "Committee reports": the reports Parliament's committees published about
 * this bill, each linking to its PDF and to the committee, with msingi's
 * summary of what the committee found where there is one. Renders nothing
 * when there are none.
 */
export function BillReports({ reports }: { reports: BillReport[] }) {
  const [showAll, setShowAll] = useState(false);
  if (reports.length === 0) return null;

  const shown = showAll ? reports : reports.slice(0, INITIAL);

  return (
    <section className="mb-8 rounded-xl border border-border bg-surface p-5">
      <h2 className="mb-3 text-xs font-medium uppercase tracking-widest text-muted">
        Committee reports
      </h2>
      <ul className="divide-y divide-border">
        {shown.map((r) => (
          <li key={r.id} className="py-3 first:pt-0 last:pb-0">
            <a
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium leading-snug text-text hover:text-accent hover:underline"
            >
              {r.title} ↗
            </a>
            <p className="mt-0.5 text-xs text-muted">
              <Link to={`/committees/${r.committeeId}`} className="hover:text-accent">
                {r.committeeName}
              </Link>{" "}
              · <span className="tabular-nums">{reportMonth(r.uploadedMonth)}</span> · PDF
            </p>
            {r.summary && <ReportSummary summary={r.summary} model={r.summaryModel} />}
          </li>
        ))}
      </ul>
      {reports.length > INITIAL && (
        <Button variant="text" size="sm" className="mt-3" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show fewer" : `Show all ${reports.length} reports`}
        </Button>
      )}
    </section>
  );
}

/** A report's summary, folded away until asked for: each one runs to a few paragraphs. */
function ReportSummary({ summary, model }: { summary: string; model: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <Button variant="text" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "Hide summary" : "What the committee found"}
      </Button>
      {open && (
        <div className="mt-2">
          <MarkdownContent content={summary} className="text-sm" />
          <ModelBadge model={model} />
        </div>
      )}
    </div>
  );
}
