// Egen byggkonfiguration (ersätter @lovable.dev/vite-tanstack-config).
// Bygger TanStack Start till en Cloudflare Worker via nitro.
import path from "node:path";
import { defineConfig, loadEnv, type ConfigEnv } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

export default (env: ConfigEnv) => {
  // Serverrutter behöver variabler utan VITE_-prefix (t.ex. SUPABASE_SERVICE_ROLE_KEY)
  // när man kör lokalt. I Cloudflare kommer de i stället från Worker-miljön.
  const serverEnv = loadEnv(env.mode, process.cwd(), "");
  Object.assign(process.env, serverEnv);

  // VITE_* bakas in i klientkoden vid bygget.
  const clientEnv = loadEnv(env.mode, process.cwd(), "VITE_");
  const define: Record<string, string> = {};
  for (const [key, value] of Object.entries(clientEnv)) {
    define[`import.meta.env.${key}`] = JSON.stringify(value);
  }

  return defineConfig({
    define,
    css: { transformer: "lightningcss" },
    plugins: [
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({ server: { entry: "server" } }),
      nitro({
        preset: "cloudflare-module",
        cloudflare: { nodeCompat: true, deployConfig: true },
      }),
      viteReact(),
    ],
    resolve: {
      alias: {
        "@": path.resolve(process.cwd(), "src"),
        // React Email's htmlparser2 behöver entities v4.5.0; nyare kopior bryter SSR.
        "entities/lib/decode.js": path.resolve(process.cwd(), "node_modules/entities/lib/decode.js"),
        "entities/lib/encode.js": path.resolve(process.cwd(), "node_modules/entities/lib/encode.js"),
        entities: path.resolve(process.cwd(), "node_modules/entities"),
      },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
  });
};
