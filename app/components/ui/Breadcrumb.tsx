import { Link } from "react-router";

/**
 * "Members / Orero Peter Ochieng". Earlier steps are grey links; the last
 * one is the page you're on, in the main text colour so it stands out.
 */
export function Breadcrumb({
  trail,
  current,
  className = "mb-2",
}: {
  trail: { label: string; to: string }[];
  current: string;
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={`text-sm text-muted ${className}`}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {trail.map((step) => (
          <li key={step.to} className="flex items-center gap-1.5">
            <Link to={step.to} className="hover:text-accent hover:underline">
              {step.label}
            </Link>
            <span aria-hidden="true">/</span>
          </li>
        ))}
        <li aria-current="page" className="min-w-0 truncate font-medium text-text">
          {current}
        </li>
      </ol>
    </nav>
  );
}
