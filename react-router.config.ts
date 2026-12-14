import type { Config } from "@react-router/dev/config";

export default {
  // Server-side render by default, to enable SPA mode set this to `false`
  ssr: true,
  // Required by @cloudflare/vite-plugin, which builds the server for workerd.
  future: { v8_viteEnvironmentApi: true },
} satisfies Config;
