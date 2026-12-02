import { BILL_STAGE_LABELS, type BillStageKind } from "~/lib/bill-stage";

// Gold marks a bill that became law, red one the House has passed and the
// President has not yet assented to, neutral the live one, faded the dead one.
const BADGE_STYLES: Record<BillStageKind, string> = {
  law: "bg-secondary-subtle text-secondary",
  passed: "bg-accent-subtle text-accent",
  in_progress: "bg-surface text-text",
  stopped: "bg-surface text-muted",
  unrecorded: "border border-dashed border-border text-muted",
};

export function formatStageDate(value: string | Date | null | undefined) {
  if (!value) return null;
  return new Date(value).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Where a bill stands, as mzalendo's tracker reports it. The tracker's own
 * wording is shown, so a lapsed bill reads "Lapsed" rather than a bucket name.
 */
export function BillStageBadge({
  kind,
  stage,
  date,
  className = "",
}: {
  kind: BillStageKind | null;
  stage?: string | null;
  date?: string | Date | null;
  className?: string;
}) {
  if (!kind) return null;
  const label =
    kind === "unrecorded" ? BILL_STAGE_LABELS.unrecorded : (stage ?? BILL_STAGE_LABELS[kind]);
  const when = formatStageDate(date);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-control px-2 py-0.5 text-xs ${BADGE_STYLES[kind]} ${className}`}
    >
      {label}
      {when && (
        <>
          <span aria-hidden="true" className="opacity-50">
            ·
          </span>
          <span className="tabular-nums opacity-80">{when}</span>
        </>
      )}
    </span>
  );
}
