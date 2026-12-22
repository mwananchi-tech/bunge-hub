/**
 * Msingi Stepper: shows the steps of a process in order, and where it is now,
 * like an order going Ordered, Packed, Shipped, Delivered.
 *
 * Each step has a status:
 * - done: finished.
 * - current: where things are now. Use exactly one.
 * - upcoming: not reached yet.
 *
 * It's read only: nothing is clickable and nothing moves.
 *
 * Copied from Msingi, Bunge Hub's design system. Only `colours` below differs: in
 * progress is gold, done and success are green, stopped is grey. Make any other
 * change in Msingi first, then copy it here.
 *
 * Anatomy (each part carries data-part, in this order)
 * 1. Container (container): the pill around each step. Always shown. size, tone.
 * 2. Indicator (indicator): a tick or an X. indicators.
 * 3. Label (label): the step's name. steps[].label.
 * 4. Helper text (helper-text): a date or short note. steps[].helperText.
 * 5. Connector (connector): the arrow or line to the next step. Always shown.
 *
 * Plain React, no framework imports. Needs no other file.
 */

export type StepStatus = "done" | "current" | "upcoming";
export type StepperTone = "progress" | "success" | "stopped";
export type StepperSize = "sm" | "md";
export type StepperOrientation = "horizontal" | "vertical" | "auto";

export interface Step {
  label: string;
  status: StepStatus;
  /** A date or short note, already formatted, like "3 Dec". */
  helperText?: string;
}

export interface StepperProps {
  /** In the order they happen: done, then the current one, then upcoming. */
  steps: Step[];
  /** Tick for done, X for not done. All steps have one or none do. Default true. */
  indicators?: boolean;
  /** How the current step is going: moving, reached a good end, or ended early. */
  tone?: StepperTone;
  size?: StepperSize;
  /** auto is vertical below 640px and horizontal from there up. */
  orientation?: StepperOrientation;
  /** Names the list for screen readers, like "Order progress". */
  "aria-label": string;
  className?: string;
}

/** Every colour the Stepper uses. A project with its own colours changes them here. */
const colours = {
  done: { pill: "border-border bg-surface text-text", indicator: "bg-green text-bg" },
  upcoming: {
    pill: "border-dashed border-border bg-bg text-muted",
    indicator: "border border-border text-muted",
  },
  progress: {
    pill: "border-gold bg-secondary-subtle text-secondary",
    indicator: "border border-gold text-secondary",
  },
  success: { pill: "border-green bg-green-subtle text-green", indicator: "bg-green text-bg" },
  stopped: {
    pill: "border-muted bg-surface text-muted",
    indicator: "border border-muted text-muted",
  },
  travelled: "bg-green text-green",
  ahead: "bg-border text-border",
};

const sizes = {
  md: {
    pill: "py-1.5 pr-3.5",
    start: "pl-2",
    startBare: "pl-3.5",
    indicator: "size-4",
    text: "flex flex-col",
    label: "text-sm",
    helper: "text-xs",
    arrow: "w-6",
    line: "ml-4",
  },
  sm: {
    pill: "py-0.5 pr-2.5 text-xs",
    start: "pl-1.5",
    startBare: "pl-2.5",
    indicator: "size-3.5",
    text: "",
    label: "",
    helper: "",
    arrow: "w-3.5",
    line: "ml-[13px]",
  },
};

const arrowHead =
  "after:absolute after:top-1/2 after:-right-px after:-translate-y-1/2 after:border-y-4 after:border-l-[5px] after:border-y-transparent after:border-l-current";

const statusText = { done: "done", current: "current step", upcoming: "upcoming" };

export function Stepper({
  steps,
  indicators = true,
  tone = "progress",
  size = "md",
  orientation = "horizontal",
  "aria-label": ariaLabel,
  className = "",
}: StepperProps) {
  const s = sizes[size];
  // auto draws both, and the screen's width hides one (from screen readers too).
  const auto = orientation === "auto";
  const layouts = auto ? (["vertical", "horizontal"] as const) : [orientation];

  return layouts.map((layout) => {
    const vertical = layout === "vertical";
    const list = vertical
      ? `inline-flex max-w-full flex-col ${auto ? "sm:hidden" : ""}`
      : `${auto ? "hidden sm:flex" : "flex"} flex-wrap items-center gap-y-2`;
    return (
      <ol key={layout} aria-label={ariaLabel} className={`${list} ${className}`}>
        {steps.map((step, i) => {
          const colour = colours[step.status === "current" ? tone : step.status];
          const tick = step.status === "done" || (step.status === "current" && tone === "success");
          const path = step.status === "upcoming" ? colours.ahead : colours.travelled;
          const helper = step.helperText || (step.status === "upcoming" ? "Not yet" : "");
          return (
            <li
              key={`${step.label}-${i}`}
              aria-current={step.status === "current" ? "step" : undefined}
              className={vertical ? "flex flex-col" : "flex max-w-full items-center"}
            >
              {i > 0 && (
                <span
                  aria-hidden="true"
                  data-part="connector"
                  className={`${vertical ? `h-3 w-0.5 ${s.line}` : `relative mx-1 h-0.5 shrink-0 ${s.arrow} ${arrowHead}`} ${path}`}
                />
              )}
              <span
                data-part="container"
                className={`${vertical ? "flex" : "inline-flex"} items-center gap-2 rounded-full border ${s.pill} ${indicators ? s.start : s.startBare} ${colour.pill}`}
              >
                {indicators && (
                  <span
                    aria-hidden="true"
                    data-part="indicator"
                    className={`inline-flex shrink-0 items-center justify-center rounded-full ${s.indicator} ${colour.indicator}`}
                  >
                    <svg
                      viewBox="0 0 12 12"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-[60%]"
                    >
                      <path d={tick ? "M2.5 6.2 5 8.6l4.5-5" : "M3 3l6 6M9 3l-6 6"} />
                    </svg>
                  </span>
                )}
                <span className={s.text}>
                  <span
                    data-part="label"
                    className={`${s.label} ${step.status === "upcoming" ? "" : "font-medium"}`}
                  >
                    {step.label}
                  </span>
                  {/* Small steps have one line, so only the current one has room for it. */}
                  {helper && (size === "md" || step.status === "current") && (
                    <span data-part="helper-text" className={`${s.helper} text-muted`}>
                      {size === "sm" ? ` · ${helper}` : helper}
                    </span>
                  )}
                </span>
                <span className="sr-only">, {statusText[step.status]}</span>
              </span>
            </li>
          );
        })}
      </ol>
    );
  });
}
