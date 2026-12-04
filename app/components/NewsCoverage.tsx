import { useState } from "react";

import { Button } from "~/components/ui/Button";
import type { NewsStory } from "~/lib/queries/news.server";

const INITIAL = 4;

function formatDate(date: Date | string | null) {
  if (!date) return null;
  return new Date(date).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * "In the news": stories from Kenyan outlets that odnelazm's news target
 * linked to this bill or topic. Renders nothing when there are none.
 */
export function NewsCoverage({ stories }: { stories: NewsStory[] }) {
  const [showAll, setShowAll] = useState(false);
  if (stories.length === 0) return null;

  const shown = showAll ? stories : stories.slice(0, INITIAL);
  const model = stories[0]?.model?.split(",")[0]?.trim();

  return (
    <section className="mb-8 rounded-xl border border-border bg-surface p-5">
      <h2 className="mb-3 text-xs font-medium uppercase tracking-widest text-muted">In the news</h2>
      <ul className="divide-y divide-border">
        {shown.map((story) => (
          <li key={story.url} className="py-3 first:pt-0 last:pb-0">
            <a
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium leading-snug text-text hover:text-accent hover:underline"
            >
              {story.title} ↗
            </a>
            <div className="mt-1 text-xs text-muted">
              {story.outlet}
              {story.publishedAt && (
                <>
                  {" · "}
                  <span className="tabular-nums">{formatDate(story.publishedAt)}</span>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {stories.length > INITIAL && (
        <Button
          variant="text"
          size="sm"
          className="mt-3"
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Show fewer" : `Show all ${stories.length} stories`}
        </Button>
      )}
      <p className="mt-3 text-xs text-muted">
        Picked from Kenyan news sites by an AI model{model ? ` (${model})` : ""}. Stories belong to
        their publishers; a link can occasionally be off topic.
      </p>
    </section>
  );
}
