import type { ReactNode } from "react";

/**
 * Section: one titled part of a page, spaced the way AGENTS.md sets out.
 *
 * - 48px above it and no divider line. Space separates sections, not lines.
 * - A serif heading, an optional one-line intro 4px under it, then the content
 *   16px below.
 *
 * Groups inside a section are the content's job: `mt-6` between them.
 */
export function Section({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-12">
      <h2 className={`font-serif text-xl ${intro ? "mb-1" : "mb-4"}`}>{title}</h2>
      {intro && <p className="mb-4 text-sm text-muted">{intro}</p>}
      {children}
    </section>
  );
}
