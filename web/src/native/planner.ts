import { buildDemoState } from "@/features/home/demoSeed";
import { DEFAULT_APP_STATE } from "@/domain/training/default-state";

export const demo = import.meta.env.VITE_DEMO === "1";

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

  if (saved || !demo) {
    return saved;
  }

  const seed = JSON.stringify({ ...DEFAULT_APP_STATE, ...buildDemoState() });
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
