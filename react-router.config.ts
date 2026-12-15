import type { Config } from "@react-router/dev/config";

export default {
  // Server-side render by default, to enable SPA mode set this to `false`
  ssr: true,
  // Send the whole route manifest with the first page. The default ("lazy")
  // makes the browser fetch /__manifest after every page for the links on it;
  // that was half of all Worker requests, and with 15 routes the full
  // manifest is small.
  routeDiscovery: { mode: "initial" },
  // Required by @cloudflare/vite-plugin, which builds the server for workerd.
  future: { v8_viteEnvironmentApi: true },
} satisfies Config;
