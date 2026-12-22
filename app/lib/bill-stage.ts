import type { Step, StepperTone } from "~/components/ui/Stepper";
import { formatDate } from "~/lib/format";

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

/** The tracker's stages in the order a bill meets them, with the names we show. */
const PATH = [
  { tracker: "First Reading", label: "First Reading" },
  { tracker: "Second Reading", label: "Second Reading" },
  { tracker: "Committee of the Whole House", label: "Committee Stage" },
  { tracker: "Third Reading", label: "Third Reading" },
  { tracker: "Presidential Assent", label: "Assent" },
];

/** "Message from the Senate conveyed on 06/08/2026": a Senate bill whose readings
 *  are now happening in the National Assembly. The message comes before them. */
const FROM_SENATE = /^Message (?:from|received from) the Senate\b/i;
/** "Passed; Forwarded to the Senate on 19/12/2025" */
const TO_SENATE = /\bForwarded to the Senate\b/i;

/** The day/month/year date inside the tracker's wording, if it has one. */
function dateInStage(stage: string): string | undefined {
  const [, d, m, y] = stage.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) ?? [];
  return d ? formatDate(`${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`) : undefined;
}

export type BillStageRecord = {
  stage: string | null;
  stageKind: BillStageKind | null;
  stageDate: string | Date | null;
  stageHistory: BillStageStep[] | null;
};

/**
 * The steps a bill's Stepper shows, built from the tracker's record, so a new
 * stage in the data shows up here on its own. Null when the tracker has none.
 *
 * - in progress: the stages reached, the last of them current, then what's left.
 * - passed: ends on a green "Passed", with Assent still to come.
 * - law: ends on a green "Signed into law".
 * - stopped: the stages reached, then how it ended (Withdrawn, Lapsed, Defeated).
 */
export function billSteps(bill: BillStageRecord): { steps: Step[]; tone: StepperTone } | null {
  const { stage, stageKind } = bill;
  if (!stage || !stageKind || stageKind === "unrecorded") return null;

  const dates = new Map((bill.stageHistory ?? []).map((s) => [s.label, s.date]));
  const stageDate = bill.stageDate ? formatDate(bill.stageDate) : undefined;
  const reached: Step[] = [];
  let last = -1;
  PATH.forEach(({ tracker, label }, i) => {
    if (!dates.has(tracker)) return;
    const date = dates.get(tracker);
    reached.push({ label, status: "done", helperText: date ? formatDate(date) : undefined });
    last = i;
  });
  const ahead = (from: number): Step[] =>
    PATH.slice(from).map(({ label }) => ({ label, status: "upcoming" }));

  if (stageKind === "stopped") {
    // The tracker often repeats the last reading's date here, which isn't when it ended.
    const helperText = stageDate === reached.at(-1)?.helperText ? undefined : stageDate;
    return {
      steps: [...reached, { label: stage, status: "current", helperText }],
      tone: "stopped",
    };
  }

  if (TO_SENATE.test(stage)) {
    const sent: Step = {
      label: "Sent to the Senate",
      status: "current",
      helperText: dateInStage(stage),
    };
    return { steps: [...reached, sent, ...ahead(PATH.length - 1)], tone: "progress" };
  }

  // No dated history: the stage itself is all we know.
  if (last === -1) {
    last = PATH.findIndex(({ tracker }) => tracker === stage);
    reached.push({ label: PATH[last]?.label ?? stage, status: "done", helperText: stageDate });
    if (last === -1) last = PATH.length;
  }

  const current = reached[reached.length - 1];
  current.status = "current";
  if (stageKind === "law") current.label = "Signed into law";
  if (stageKind === "passed") current.label = "Passed";
  if (FROM_SENATE.test(stage)) {
    reached.unshift({ label: "From the Senate", status: "done", helperText: dateInStage(stage) });
  }
  return {
    steps: stageKind === "law" ? reached : [...reached, ...ahead(last + 1)],
    tone: stageKind === "in_progress" ? "progress" : "success",
  };
}
