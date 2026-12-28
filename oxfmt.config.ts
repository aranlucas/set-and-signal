import { format } from "@aranlucas/oxforge/format";
import web from "./app/oxfmt.config.ts";

export default format({
  sortTailwindcss: { stylesheet: "app/src/app/index.css" },
  ignorePatterns: [
    ...(web.ignorePatterns ?? []).map((pattern) => `app/${pattern}`),
    // Preserve the compact catalog embedded verbatim in the Go binary.
    "packages/training/catalog.json",
    // Imported applications own their formatting policy.
    "app/**",
  ],
});
