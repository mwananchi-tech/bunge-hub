import { useState } from "react";

import { Button } from "~/components/ui/Button";
import { Stepper } from "~/components/ui/Stepper";
import { type BillStageRecord, billSteps } from "~/lib/bill-stage";
import { plural } from "~/lib/format";

const LABEL = "Where the bill stands";

/**
 * A bill's path through Parliament, as a Stepper.
 *
 * - page: every step with its date. Stacked on phones.
 * - row:  the small one-line version for lists. Phones show only the step the bill
 *         is on, with links that open the earlier and next stages.
 *
 * Shows nothing when the tracker has no record of the bill.
 */
export function BillStepper({ bill, variant }: { bill: BillStageRecord; variant: "page" | "row" }) {
  const [open, setOpen] = useState(false);
  const path = billSteps(bill);
  if (!path) return null;
  const { steps, tone } = path;

  if (variant === "page") {
    return <Stepper steps={steps} tone={tone} orientation="auto" aria-label={LABEL} />;
  }

  const at = steps.findIndex((s) => s.status === "current");
  const earlier = at;
  const next = steps.length - at - 1;
  const toggle = { size: "sm", variant: "text", "aria-expanded": open } as const;
  return (
    <>
      <div className="hidden sm:block">
        <Stepper steps={steps} tone={tone} size="sm" aria-label={LABEL} />
      </div>
      {/* Above the row's stretched link, so the buttons can be tapped */}
      <div className="relative z-10 sm:hidden">
        {open ? (
          <div className="flex flex-col items-start gap-1">
            <Stepper
              steps={steps}
              tone={tone}
              size="sm"
              orientation="vertical"
              aria-label={LABEL}
            />
            <Button {...toggle} className="-ml-2" onClick={() => setOpen(false)}>
              Hide stages
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-start">
            {earlier > 0 && (
              <Button {...toggle} className="-ml-2" onClick={() => setOpen(true)}>
                ‹ {plural(earlier, "earlier stage", "earlier stages")}
              </Button>
            )}
            <Stepper steps={[steps[at]]} tone={tone} size="sm" aria-label={LABEL} />
            {next > 0 && (
              <Button {...toggle} className="-ml-2" onClick={() => setOpen(true)}>
                {plural(next, "next stage", "next stages")} ›
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
