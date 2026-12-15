import { Link } from "react-router";

import { formatCount } from "~/lib/format";

/* A number with a label. With `to`, the whole tile is a link: a quiet "View" at rest;
   on hover it tints, lifts and "View" turns red as the arrow slides in. Phones have no
   hover, so they show the arrow on its own. */
export function StatTile({
  value,
  label,
  to,
  className = "",
}: {
  value: number;
  label: string;
  to?: string;
  className?: string;
}) {
  const body = (
    <>
      <span className="mb-1 block font-serif text-3xl leading-none sm:text-4xl">
        {formatCount(value)}
      </span>
      <span className="text-sm text-muted">{label}</span>
    </>
  );
  const base = `relative block rounded-control border border-border bg-bg p-4 ${className}`;
  if (!to) return <div className={base}>{body}</div>;
  return (
    <Link
      to={to}
      className={`group ${base} transition hover:-translate-y-0.5 hover:border-accent hover:bg-accent-subtle hover:shadow-md`}
    >
      {body}
      <span className="absolute top-1/2 right-4 inline-flex -translate-y-1/2 items-center text-sm font-medium text-muted transition-colors group-hover:text-accent sm:top-auto sm:bottom-4 sm:translate-y-0">
        <span className="hidden sm:inline">View</span>
        <span
          aria-hidden="true"
          className="text-lg text-accent transition-all sm:ml-0 sm:max-w-0 sm:overflow-hidden sm:text-sm sm:opacity-0 sm:group-hover:ml-2 sm:group-hover:max-w-4 sm:group-hover:opacity-100"
        >
          →
        </span>
      </span>
    </Link>
  );
}
