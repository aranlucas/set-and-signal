import { DEFAULT_APP_STATE } from "@/domain/training/default-state";

export const demo = import.meta.env.VITE_DEMO === "1";

const demoSeed = demo ? (await import("@/features/home/demoSeed")).buildDemoState : null;

export function initialRoute() {
  return (
    location.hash.slice(2).split("?")[0] ||
    (new URLSearchParams(location.search).has("planner") ? "plan" : "")
  );
}

export function legacyProfile(owner: string) {
  if (owner) {
    const active = localStorage.getItem("gym_active:" + owner);

    return active ? `{"active":${active}}` : null;
  }

  const saved = localStorage.getItem("gym_state_v1");

  if (saved || !demoSeed) {
    return saved;
  }

  const seed = JSON.stringify({ ...DEFAULT_APP_STATE, ...demoSeed() });
  localStorage.setItem("gym_state_v1", seed);

  return seed;
}

export function updateRoute(route: string) {
  const url = new URL(location.href);
  url.searchParams.delete("planner");
  url.hash = route ? "/" + route : "";
  history.replaceState(null, "", url);
}

export function listenRoute(listener: () => void) {
  window.addEventListener("hashchange", listener);

  return () => window.removeEventListener("hashchange", listener);
}

export function writeGuest(raw: string, expected?: string | null) {
  if (localStorage.getItem("gym_state_v1") !== expected) {
    throw new Error("Your plan changed in another tab. Reload before saving.");
  }

  localStorage.setItem("gym_state_v1", raw);

  return true;
}

export function mcpEndpoint(base: string) {
  return demo ? "" : (base || location.origin) + "/mcp";
}

export const shareLabel = "Copy";

export async function sharePlannerText(text: string) {
  await navigator.clipboard.writeText(text);

  return "Copied";
}
