import { useEffect, useState } from "react";

/** "⌘K" on Apple devices, "Ctrl+K" elsewhere. Starts as "⌘K" on the server and
 *  corrects itself after hydration. */
export function useShortcutLabel() {
  const [label, setLabel] = useState("⌘K");
  useEffect(() => {
    const isMac =
      /Mac|iPhone|iPad|iPod/.test(navigator.platform) || navigator.userAgent.includes("Mac");
    setLabel(isMac ? "⌘K" : "Ctrl+K");
  }, []);
  return label;
}
