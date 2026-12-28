/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { defineConfig, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const backend = process.env.API_TARGET || "http://127.0.0.1:3000";

const media = process.env.MEDIA_TARGET;

const proxy: Record<string, ProxyOptions> = {};

proxy["/api"] = { target: backend, changeOrigin: true };

// Keep login cookies, OAuth callbacks, and MCP discovery on the browser origin.
if (process.env.PORTLESS_URL) {
  proxy["/.well-known"] = { target: backend, changeOrigin: true };
  proxy["/mcp"] = { target: backend, changeOrigin: true };
}

if (media) {
  proxy["/img"] = { target: media, changeOrigin: true };
  proxy["/gif"] = { target: media, changeOrigin: true };
}

const platform = (file: string) => fileURLToPath(new URL("./src/native/" + file, import.meta.url));

const adapters = new Map(
  Object.entries({
    "./platform": "planner.ts",
    "../planner/platform": "planner.ts",
    "./account-session": "account.ts",
    "../data/account-session": "account.ts",
    "./exports": "files.ts",
    "../data/exports": "files.ts",
    "./notifications": "device.ts",
    "../data/notifications": "device.ts",
    "../data/surfaces": "device.ts",
  }),
);

export default defineConfig({
  define: {
    "process.env.EXPO_PUBLIC_FIVEFOLD_PERF": "undefined",
    "process.env.EXPO_PUBLIC_FIVEFOLD_SEED": "undefined",
    "process.env.EXPO_PUBLIC_API_URL": "undefined",
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "training-platform",
      enforce: "pre",
      resolveId(id, importer) {
        if (!importer?.includes("/apps/android/")) {
          return;
        }

        if (id.startsWith("@expo/material-symbols/")) {
          return "\0symbol:" + id;
        }

        const file = adapters.get(id);

        if (file) {
          return platform(file);
        }
      },
      load(id) {
        if (id.startsWith("\0symbol:")) {
          return "export default " + JSON.stringify(id.split("/").pop()?.split(".")[0]);
        }
      },
    },
  ],
  base: "./",
  resolve: {
    tsconfigPaths: true,
    dedupe: ["react", "react-dom"],
    alias: [
      {
        find: /^react-native$/,
        replacement: fileURLToPath(import.meta.resolve("react-native-web")),
      },
      { find: "@expo/ui/jetpack-compose/modifiers", replacement: platform("modifiers.ts") },
      { find: "@expo/ui/jetpack-compose", replacement: platform("controls.tsx") },
      { find: "expo-sqlite", replacement: platform("database.ts") },
      {
        find: /^expo-(crypto|haptics|web-browser|keep-awake)$/,
        replacement: platform("device.ts"),
      },
    ],
  },
  server: {
    proxy,
  },
  build: { chunkSizeWarningLimit: 1500 },
  test: {
    environment: "node",
    // Share the plugin's ESM web implementation with platform adapter spies.
    // Externalizing it loads a separate bundled CommonJS class instead.
    server: { deps: { inline: ["@capacitor/filesystem"] } },
    alias: [
      {
        find: /^@capacitor\/filesystem$/,
        replacement: fileURLToPath(
          new URL("./node_modules/@capacitor/filesystem/dist/esm/index.js", import.meta.url),
        ),
      },
    ],
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
  },
});
