import type { SearchResult } from "~/lib/server/queries/search.server";

/**
 * What the search palette showed when a result was picked, saved against the
 * history entry it was picked from (React Router's `location.key`). Going back
 * to that entry reopens the palette as it was, with no new search.
 */
export type PaletteSnapshot = {
  query: string;
  results: SearchResult[];
  tab: "all" | SearchResult["type"];
  activeIdx: number;
  scrollTop: number;
};

const PREFIX = "bh:palette:";
const INDEX = "bh:palette-keys";
/** Older snapshots are dropped, so a long session can't fill sessionStorage. */
const KEEP = 10;

export function savePaletteSnapshot(key: string, snapshot: PaletteSnapshot) {
  try {
    const keys = readKeys().filter((k) => k !== key);
    keys.push(key);
    for (const old of keys.splice(0, Math.max(0, keys.length - KEEP))) {
      sessionStorage.removeItem(PREFIX + old);
    }
    sessionStorage.setItem(PREFIX + key, JSON.stringify(snapshot));
    sessionStorage.setItem(INDEX, JSON.stringify(keys));
  } catch {
    // Storage full or blocked: going back just won't reopen the palette.
  }
}

export function readPaletteSnapshot(key: string): PaletteSnapshot | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as PaletteSnapshot) : null;
  } catch {
    return null;
  }
}

/** Closing the palette without picking a result means the search is done with. */
export function forgetPaletteSnapshot(key: string) {
  try {
    sessionStorage.removeItem(PREFIX + key);
    sessionStorage.setItem(INDEX, JSON.stringify(readKeys().filter((k) => k !== key)));
  } catch {
    // Nothing to forget.
  }
}

function readKeys(): string[] {
  try {
    const raw = sessionStorage.getItem(INDEX);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}
