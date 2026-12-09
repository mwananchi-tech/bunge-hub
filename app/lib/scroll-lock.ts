import { useEffect } from "react";

/* How many open dialogs hold the lock, and the page's styles from before the first. */
let holders = 0;
let saved: { overflow: string; paddingRight: string } | null = null;

/**
 * Stops the page behind a dialog from scrolling while `active`. Every dialog
 * (sheet, pop-up, palette) uses this, so the page never moves under one.
 *
 * It locks <html>, the element that actually scrolls; locking <body> alone
 * leaves the page scrollable. Padding stands in for the scrollbar so the layout
 * does not jump. The count lets dialogs stack: the page unlocks when the last closes.
 */
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    if (holders++ === 0) {
      saved = { overflow: root.style.overflow, paddingRight: root.style.paddingRight };
      const scrollbar = window.innerWidth - root.clientWidth;
      root.style.overflow = "hidden";
      if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
    }
    return () => {
      if (--holders === 0 && saved) {
        root.style.overflow = saved.overflow;
        root.style.paddingRight = saved.paddingRight;
        saved = null;
      }
    };
  }, [active]);
}
