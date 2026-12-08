import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import type { SearchResult } from "~/lib/queries/search.server";
import { snippetParts } from "~/lib/search-snippet";

type ResultType = SearchResult["type"];
type Tab = "all" | ResultType;

/** Fixed order for the tabs and for the groups under "All". */
const TYPES: ResultType[] = ["member", "bill", "topic"];

const TYPE_LABELS: Record<ResultType, string> = {
  member: "Members",
  bill: "Bills",
  topic: "Topics",
};

/** Under "All", each group shows this many, then "Show all" opens its tab. */
const ALL_PREVIEW = 3;

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [tab, setTab] = useState<Tab>("all");
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      setActiveIdx(0);
      setTab("all");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // Lock the page behind the palette so scrolling the results (or the backdrop)
  // never moves it. Padding stands in for the scrollbar so the layout does not jump.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const { overflow, paddingRight } = root.style;
    const scrollbar = window.innerWidth - root.clientWidth;
    root.style.overflow = "hidden";
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
    return () => {
      root.style.overflow = overflow;
      root.style.paddingRight = paddingRight;
    };
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // Debounced search
  useEffect(() => {
    if (query.length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        setResults(data.results ?? []);
        setActiveIdx(0);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const byType = Object.fromEntries(
    TYPES.map((type) => [type, results.filter((r) => r.type === type)])
  ) as Record<ResultType, SearchResult[]>;
  const totals = Object.fromEntries(
    TYPES.map((type) => [type, byType[type][0]?.total ?? 0])
  ) as Record<ResultType, number>;

  // The groups on screen: every type with results under "All" (a short preview each),
  // or just the chosen type in full.
  const groups = (tab === "all" ? TYPES : [tab])
    .map((type) => ({
      type,
      items: tab === "all" ? byType[type].slice(0, ALL_PREVIEW) : byType[type],
    }))
    .filter((g) => g.items.length > 0);
  const flat = groups.flatMap((g) => g.items);

  function chooseTab(next: Tab) {
    setTab(next);
    setActiveIdx(0);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, flat.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    }
    if (e.key === "Enter" && flat[activeIdx]) {
      navigate(flat[activeIdx].urlPath);
      onClose();
    }
  }

  if (!open) return null;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "all", label: "All" },
    ...TYPES.map((type) => ({ id: type, label: TYPE_LABELS[type], count: totals[type] })),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4"
      style={{ backgroundColor: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Search"
        className="w-full max-w-xl rounded-xl shadow-2xl overflow-hidden"
        style={{ backgroundColor: "var(--color-bg)", border: "1px solid var(--color-border)" }}
      >
        {/* Input */}
        <div
          className="flex items-center gap-3 px-4 py-3 border-b"
          style={{ borderColor: "var(--color-border)" }}
        >
          <svg
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--color-muted)" }}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z"
            />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search members, bills, topics…"
            className="flex-1 bg-transparent outline-none text-sm"
            style={{ color: "var(--color-text)" }}
          />
          {loading && (
            <div
              className="w-3 h-3 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: "var(--color-accent)" }}
            />
          )}
        </div>

        {/* Tabs: one pill per kind of result, like LinkedIn's search */}
        {results.length > 0 && (
          <div
            role="tablist"
            aria-label="Result type"
            className="flex gap-2 overflow-x-auto border-b border-border px-4 py-3"
          >
            {tabs.map((t) => {
              const selected = tab === t.id;
              const empty = t.count === 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  disabled={empty}
                  onClick={() => chooseTab(t.id)}
                  className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors sm:h-8 sm:px-3 ${
                    selected
                      ? "border-transparent bg-accent text-accent-contrast"
                      : "border-border bg-surface text-text hover:border-accent hover:text-accent disabled:cursor-default disabled:opacity-40 disabled:hover:border-border disabled:hover:text-text"
                  }`}
                >
                  {t.label}
                  {t.count !== undefined && (
                    <span className={selected ? "opacity-80" : "text-muted"}>{t.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Results */}
        {results.length > 0 && (
          <div className="max-h-96 overflow-y-auto overscroll-contain py-2">
            {groups.map(({ type, items }) => (
              <div key={type}>
                {tab === "all" && (
                  <div
                    className="px-4 pt-3 pb-1 text-xs font-medium uppercase tracking-widest"
                    style={{ color: "var(--color-muted)" }}
                  >
                    {TYPE_LABELS[type]}
                  </div>
                )}
                {items.map((item) => {
                  const idx = flat.indexOf(item);
                  return (
                    <button
                      key={item.id}
                      className="w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors"
                      style={{
                        backgroundColor: idx === activeIdx ? "var(--color-surface)" : "transparent",
                      }}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        navigate(item.urlPath);
                        onClose();
                      }}
                    >
                      <span className="flex-1 min-w-0">
                        <span className="block truncate text-sm">{item.title}</span>
                        <span
                          className="block truncate text-xs"
                          style={{ color: "var(--color-muted)" }}
                        >
                          {item.subtitle}
                        </span>
                        {item.snippet && (
                          <span
                            className="mt-0.5 block text-xs line-clamp-2"
                            style={{ color: "var(--color-muted)" }}
                          >
                            <span className="font-medium">In AI summary: </span>
                            {snippetParts(item.snippet).map((part, i) =>
                              part.match ? (
                                <mark
                                  key={i}
                                  className="rounded-sm bg-accent-subtle px-0.5 text-accent"
                                >
                                  {part.text}
                                </mark>
                              ) : (
                                <span key={i}>{part.text}</span>
                              )
                            )}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
                {tab === "all" && totals[type] > items.length && (
                  <button
                    type="button"
                    onClick={() => chooseTab(type)}
                    className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-medium text-accent hover:underline sm:min-h-8"
                  >
                    More {TYPE_LABELS[type].toLowerCase()}
                    <span aria-hidden="true">→</span>
                  </button>
                )}
              </div>
            ))}
            {tab !== "all" && totals[tab] > byType[tab].length && (
              <p className="px-4 pt-2 pb-1 text-xs text-muted">
                Showing the {tab === "member" ? "top" : "latest"} {byType[tab].length} of{" "}
                {totals[tab]}. Add a word to narrow it down.
              </p>
            )}
          </div>
        )}

        {query.length >= 2 && results.length === 0 && !loading && (
          <div className="px-4 py-8 text-center text-sm" style={{ color: "var(--color-muted)" }}>
            No results for &ldquo;{query}&rdquo;
          </div>
        )}

        {query.length < 2 && (
          <div className="px-4 py-6 text-center text-sm" style={{ color: "var(--color-muted)" }}>
            Type at least 2 characters to search
          </div>
        )}
      </div>
    </div>
  );
}
