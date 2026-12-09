import { ButtonLink } from "~/components/ui/Button";
import { HOUSES, type House } from "~/lib/house";

/**
 * All, National Assembly, Senate: a row of links that filters a list page by
 * House through `?house=`. The page builds each link with `hrefFor`, so it
 * decides which of its other filters to keep.
 */
export function HouseFilter({
  house,
  hrefFor,
  className = "",
}: {
  house: House | undefined;
  hrefFor: (house: House | undefined) => string;
  className?: string;
}) {
  const options: { value: House | undefined; label: string }[] = [
    { value: undefined, label: "All" },
    ...HOUSES.map((h) => ({ value: h, label: h })),
  ];
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${className}`}>
      <span className="w-12 text-xs font-medium uppercase tracking-widest text-muted">House</span>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by House">
        {options.map((o) => {
          const active = house === o.value;
          return (
            <ButtonLink
              key={o.label}
              to={hrefFor(o.value)}
              variant={active ? "filled" : "outlined"}
              aria-current={active ? "page" : undefined}
              preventScrollReset
            >
              {o.label}
            </ButtonLink>
          );
        })}
      </div>
    </div>
  );
}
