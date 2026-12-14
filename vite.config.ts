import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [cloudflare({ viteEnvironment: { name: "ssr" } }), tailwindcss(), reactRouter()],
  // kenya-regions ships its own ESM; let Vite process it directly instead of
  // the dep-optimizer's pre-bundle, which flattens the GeoJSON rings.
  ssr: { noExternal: ["kenya-regions"] },
  resolve: {
    tsconfigPaths: true,
  },
});
