import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "@/native/App";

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
if (
  import.meta.env.VITE_MOBILE !== "1" &&
  "serviceWorker" in navigator &&
  location.protocol === "https:"
) {
  try {
    await navigator.serviceWorker.register("sw.js");
  } catch {
    // Service workers are optional for local/browser environments.
  }
}
