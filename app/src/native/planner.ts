import { z } from "zod";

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

export const healthName = "";

interface Reading {
  kg: number;
  time: number;
}

const photoList = z.array(
  z.object({ id: z.string(), uri: z.string().regex(/^data:image\/(jpeg|png);base64,/) }),
);

export function readWeights(): Promise<Reading[]> {
  return Promise.reject(new Error("Use the mobile app."));
}

export function writeWorkout(): Promise<void> {
  return Promise.reject(new Error("Use the mobile app."));
}

export function pickPhoto() {
  return new Promise<string | null>((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png";
    input.addEventListener("cancel", () => resolve(null));
    input.addEventListener("change", () => {
      const file = input.files?.[0];

      if (!file || file.size > 8000000 || !["image/jpeg", "image/png"].includes(file.type)) {
        reject(new Error("Choose a JPEG or PNG under 8 MB."));

        return;
      }

      const reader = new FileReader();
      reader.addEventListener("error", () =>
        reject(reader.error ?? new Error("Photo read failed")),
      );
      reader.addEventListener("load", () =>
        resolve(z.string().safeParse(reader.result).data ?? null),
      );
      reader.readAsDataURL(file);
    });

    input.click();
  });
}

export async function photos(owner: string, add?: string, remove?: string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("training-photos", 1);
    open.addEventListener("upgradeneeded", () => open.result.createObjectStore("photos"));
    open.addEventListener("error", () =>
      reject(open.error ?? new Error("Photo database unavailable")),
    );
    open.addEventListener("success", () => resolve(open.result));
  });

  return new Promise<z.infer<typeof photoList>>((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    const store = tx.objectStore("photos");
    const read = store.get(owner);
    let rows: z.infer<typeof photoList> = [];
    read.addEventListener("success", () => {
      const parsed = photoList.safeParse(read.result ?? []);

      if (!parsed.success) {
        tx.abort();

        return;
      }

      rows = parsed.data;

      if (add) {
        rows.push({ id: Date.now() + ".txt", uri: add });
      }

      if (remove) {
        rows = rows.filter((row) => row.id !== remove);
      }

      if (add || remove) {
        store.put(rows, owner);
      }
    });

    tx.addEventListener("complete", () => {
      db.close();
      resolve(rows);
    });

    tx.addEventListener("abort", () => {
      db.close();
      reject(tx.error ?? new Error("Could not save photos."));
    });
  });
}

const credentials = new Map<string, string>();

export function backupConfig(owner: string, config?: string) {
  if (config !== undefined) {
    credentials.set(owner, config);
  }

  return Promise.resolve(credentials.get(owner));
}

export function mcpEndpoint(base: string) {
  return demo ? "" : (base || location.origin) + "/mcp";
}

export const shareLabel = "Copy";

export async function sharePlannerText(text: string) {
  await navigator.clipboard.writeText(text);

  return "Copied";
}
