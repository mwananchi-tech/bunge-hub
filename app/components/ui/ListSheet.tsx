import { type ReactNode, useEffect } from "react";

/**
 * A pop-up for one long list, like the Filters sheet: a bottom sheet on phones and
 * a centred window on web. The header holds the title, search and chips; the body
 * scrolls; the footer holds "Show more".
 */
export function ListSheet({
  title,
  subtitle,
  onClose,
  controls,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  controls?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  // Escape closes; the page behind does not scroll while the sheet is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center">
      {/* Dimmed page: tap it to close */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="list-sheet-title"
        className="relative flex max-h-[90vh] w-full flex-col rounded-t-xl bg-bg md:max-h-[85vh] md:w-[640px] md:rounded-lg"
      >
        <div className="shrink-0 border-b border-border px-4 pt-2 pb-4 md:px-6 md:pt-4">
          <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-border md:hidden" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="list-sheet-title" className="font-serif text-xl">
                {title}
              </h2>
              {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex size-11 shrink-0 items-center justify-center rounded-control border border-border text-muted cursor-pointer hover:text-text md:size-8"
            >
              <svg
                className="size-4"
                fill="none"
                viewBox="0 0 16 16"
                stroke="currentColor"
                strokeWidth={1.5}
                aria-hidden
              >
                <path strokeLinecap="round" d="M3 3l10 10M13 3L3 13" />
              </svg>
            </button>
          </div>
          {controls}
        </div>

        <div className="flex-1 overflow-y-auto px-4 md:px-6">{children}</div>

        {footer && (
          <div className="flex shrink-0 items-center justify-between gap-4 border-t border-border px-4 py-3 text-sm text-muted md:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
