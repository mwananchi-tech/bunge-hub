/** Markers ts_headline puts around matched words in a search snippet. Control
 *  characters, so they can never come from the summary text itself. */
export const MATCH_START = "\u0002";
export const MATCH_END = "\u0003";

/** Split a snippet into plain and matched parts, in order. */
export function snippetParts(snippet: string): { text: string; match: boolean }[] {
  const parts: { text: string; match: boolean }[] = [];
  for (const [i, chunk] of snippet.split(MATCH_START).entries()) {
    const [matched, rest] = i === 0 ? [null, chunk] : chunk.split(MATCH_END, 2);
    if (matched) parts.push({ text: matched, match: true });
    if (rest) parts.push({ text: rest, match: false });
  }
  return parts;
}
