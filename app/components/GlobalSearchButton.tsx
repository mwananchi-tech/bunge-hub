import { openSearch } from "~/components/Nav";
import { useShortcutLabel } from "~/lib/hooks/use-shortcut-label";

/**
 * The site-wide search entry point, opening the command palette. It sits in
 * the page where the header hides its own search button, so a screen never
 * carries two of them.
 */
export function GlobalSearchButton({
  className = "",
  label = "Search a member, county, bill or topic",
}: {
  className?: string;
  label?: string;
}) {
  const shortcutLabel = useShortcutLabel();
  return (
    <button
      type="button"
      onClick={openSearch}
      className={`flex h-11 w-full cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-4 text-left text-sm text-muted transition-colors hover:border-muted md:h-10 ${className}`}
    >
      <SearchIcon />
      <span className="truncate">{label}</span>
      {/* Same shortcut hint as the header search; phones have no keyboard to use it */}
      <kbd className="ml-auto hidden shrink-0 rounded border border-border px-1 text-xs md:inline">
        {shortcutLabel}
      </kbd>
    </button>
  );
}

function SearchIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
    >
      <path strokeLinecap="round" d="M6.5 12a5.5 5.5 0 100-11 5.5 5.5 0 000 11zM14 14l-3-3" />
    </svg>
  );
}
