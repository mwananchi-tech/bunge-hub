/**
 * Where a bill stands, as mzalendo's tracker reports it. The tracker's own
 * wording lives on the bill (`stage`); this is the bucket used for filtering
 * and for colouring the badge.
 */
export type BillStageKind = "law" | "passed" | "stopped" | "in_progress" | "unrecorded";

/** Filter order: outcome first, then the live ones, then the unknowns. */
export const BILL_STAGE_KINDS: BillStageKind[] = [
  "law",
  "passed",
  "in_progress",
  "stopped",
  "unrecorded",
];

/** What each bucket means, in the words the filter row uses. */
export const BILL_STAGE_LABELS: Record<BillStageKind, string> = {
  law: "Signed into law",
  passed: "Passed, awaiting assent",
  in_progress: "In progress",
  stopped: "Withdrawn or lapsed",
  unrecorded: "Not recorded",
};

export function isBillStageKind(value: string | null): value is BillStageKind {
  return value !== null && (BILL_STAGE_KINDS as string[]).includes(value);
}

/** One step of the tracker's stepper. Undated steps are dropped by the pipeline. */
export type BillStageStep = {
  label: string;
  date: string | null;
};
