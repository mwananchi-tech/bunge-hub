/**
 * The kinds of topic a reader can filter a member's topics by. Parliament's own
 * section names vary ("Statement", "Statements", "Notice Of Motion", "Notices Of
 * Motions"), so each kind matches a pattern rather than one exact name.
 */
export const TOPIC_TYPES = [
  { key: "statements", label: "Statements", pattern: "statement%" },
  { key: "questions", label: "Questions", pattern: "question%" },
  { key: "motions", label: "Motions", pattern: "%motion%" },
  { key: "chair", label: "From the Chair", pattern: "%from the chair%" },
] as const;

export type TopicTypeKey = (typeof TOPIC_TYPES)[number]["key"];

export function topicTypeByKey(key: string | null | undefined) {
  return TOPIC_TYPES.find((t) => t.key === key) ?? null;
}
