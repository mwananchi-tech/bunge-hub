import { type ButtonSize, buttonClasses } from "~/components/ui/Button";
import type { ViewsEmail } from "~/lib/bill-views";

/** Opens the reader's email app with a letter on a bill to the Clerk of its House. */
export function EmailViewsLink({ views, size = "sm" }: { views: ViewsEmail; size?: ButtonSize }) {
  return (
    <a href={views.href} className={buttonClasses({ variant: "outlined", size })}>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        className="size-3.5"
      >
        <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1" />
        <path d="m2 4 6 5 6-5" />
      </svg>
      Email your views
    </a>
  );
}
