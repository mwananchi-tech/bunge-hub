import { TTL, cached } from "~/lib/cache.server";
import { db } from "~/lib/db.server";

/** A news story linked to a bill or topic by odnelazm's news target. */
export interface NewsStory {
  url: string;
  title: string;
  outlet: string;
  publishedAt: Date | null;
  model: string;
}

/** Stories about a bill, newest first. */
export async function getBillNews(billId: string): Promise<NewsStory[]> {
  return cached("news.getBillNews", { billId }, TTL.list, async () => {
    const rows = await db<NewsStory[]>`
      SELECT a.url, a.title, a.outlet, a.published_at, n.model
      FROM bill_news n
      JOIN news_articles a ON a.id = n.article_id
      WHERE n.bill_id = ${billId}
      ORDER BY COALESCE(a.published_at, a.first_seen_at) DESC
    `;
    return [...rows];
  });
}

/** Stories about a topic, newest first. */
export async function getTopicNews(topicId: string): Promise<NewsStory[]> {
  return cached("news.getTopicNews", { topicId }, TTL.list, async () => {
    const rows = await db<NewsStory[]>`
      SELECT a.url, a.title, a.outlet, a.published_at, n.model
      FROM topic_news n
      JOIN news_articles a ON a.id = n.article_id
      WHERE n.topic_id = ${topicId}
      ORDER BY COALESCE(a.published_at, a.first_seen_at) DESC
    `;
    return [...rows];
  });
}
