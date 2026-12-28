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

if ("serviceWorker" in navigator && location.protocol === "https:") {
  try {
    await navigator.serviceWorker.register("sw.js");
  } catch {
    // Service workers are optional for local/browser environments.
  }
}
