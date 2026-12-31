import { format } from "@aranlucas/oxforge/format";

export default format({
  sortTailwindcss: { stylesheet: "app/src/app/index.css" },
  ignorePatterns: [
    // Preserve the compact catalog embedded verbatim in the Go binary.
    "packages/training/catalog.json",
    // Imported applications own their formatting policy.
    "app/**",
  ],
});
