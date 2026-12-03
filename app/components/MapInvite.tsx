import { Link } from "react-router";

import { COUNTIES, MAP_HEIGHT, MAP_WIDTH } from "~/lib/county-map";

/** A small Kenya with Nairobi picked out: the way into the county map page. */
export function MapInvite() {
  return (
    <section aria-labelledby="map-invite" className="mt-10">
      <h2 id="map-invite" className="mb-3 text-xs font-medium uppercase tracking-widest text-muted">
        Who represents you?
      </h2>
      <Link
        to="/members/map"
        className="group flex items-center gap-4 rounded-lg border border-border bg-bg p-3 transition hover:border-accent hover:bg-accent-subtle"
      >
        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className="h-24 w-20 shrink-0"
          aria-hidden="true"
        >
          {COUNTIES.map((county) => (
            <path
              key={county.key}
              d={county.path}
              vectorEffect="non-scaling-stroke"
              className={
                county.key === "nairobi"
                  ? "fill-accent stroke-accent"
                  : "fill-[color-mix(in_srgb,var(--color-muted)_14%,var(--color-bg))] stroke-[color-mix(in_srgb,var(--color-muted)_70%,var(--color-bg))]"
              }
            />
          ))}
        </svg>
        <span className="min-w-0">
          <span className="block font-serif text-xl leading-tight">
            Find your county on the map
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-muted">
            See the Senator, Woman Rep and every MP for any of the 47 counties.
          </span>
          <span className="mt-1.5 block text-[13px] font-medium text-accent">
            Open the map{" "}
            <span
              aria-hidden
              className="inline-block transition-transform group-hover:translate-x-0.5"
            >
              →
            </span>
          </span>
        </span>
      </Link>
    </section>
  );
}
