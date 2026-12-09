import { useEffect, useState } from "react";

import type { Theme } from "~/lib/theme";

// Tracks the currently-applied theme (light/dark), reacting to toggles and
// system-preference changes alike, by observing the `dark` class on <html>.
// Defaults to "light" during SSR/first paint to match server-rendered markup.
export function useResolvedTheme(): Theme {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const read = () =>
      setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    read();

    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return theme;
}
