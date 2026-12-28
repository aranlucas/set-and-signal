import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const MOBILE = import.meta.env.VITE_MOBILE === "1";

const planner =
  MOBILE || location.hash.startsWith("#/") || new URLSearchParams(location.search).has("planner");

if (planner) {
  await import("@/app/index.css");
} else {
  document.body.style.margin = "0";
}

const { default: App } = planner ? await import("@/app/App") : await import("@/native/App");

const rootElement = document.querySelector("#root");

if (!rootElement) {
  throw new Error("Missing #root application mount point");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Not in the mobile build: the native shell already serves everything from disk.
if (!MOBILE && "serviceWorker" in navigator && location.protocol === "https:") {
  try {
    await navigator.serviceWorker.register("sw.js");
  } catch {
    // Service workers are optional for local/browser environments.
  }
}
