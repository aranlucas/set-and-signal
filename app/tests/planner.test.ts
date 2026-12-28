import { fileContents } from "./adapters/file-system-state";
import * as SecureStore from "expo-secure-store";
import { pendingBatches } from "../src/data/cloud-storage";
import { beforeEach, expect, it, vi } from "vitest";
import { loadState, cloudDatabase } from "../src/data/storage";
import {
  restoreCloudSession,
  signOut,
  cloudSnapshot,
  hasPlannerDraft,
  savePlannerEdit,
} from "../src/data/cloud";
import {
  decode,
  readProfile,
  saveProfile,
  saveActiveWorkout,
  startRoutine,
  finishRoutine,
} from "../src/planner/model";

beforeEach(() => {
  loadState();
  cloudDatabase().runSync("DELETE FROM planner_local");
});

it("resumes a custom workout from SQLite and saves only completed exercises", () => {
  const original = readProfile("", "{}");
  const draft = decode(JSON.stringify(original));

  const routine = {
    id: "mixed",
    name: "Mixed",
    emoji: "barbell",
    ex: [
      { id: "0025", sets: 2, reps: 5, weight: 40 },
      { id: "0043", sets: 1, reps: 5 },
    ],
  };

  draft.routines.push(routine);
  startRoutine(draft, routine);
  const set = draft.active?.entries[0].sets[0];

  if (!set) {
    throw new Error("Missing set");
  }

  set.done = true;
  saveProfile("", original, draft);
  expect(hasPlannerDraft()).toBe(true);
  const resumed = readProfile("", "{}");
  expect(resumed.active?.entries[0].sets[0].done).toBe(true);
  const next = decode(JSON.stringify(resumed));
  finishRoutine(next, "solid");
  saveProfile("", resumed, next);
  expect(hasPlannerDraft()).toBe(false);
  const saved = readProfile("", "{}");
  expect(saved.workouts).toHaveLength(1);
  expect(saved.workouts[0].entries).toHaveLength(1);
  expect(saved.workouts[0].note).toBe("solid");
  expect(saved.workouts[0].vol).toBe(200);
});

it("keeps invalid data untouched and rejects writes for another account", () => {
  const db = cloudDatabase();
  db.runSync("INSERT INTO planner_local(owner,value) VALUES(?,?)", "", "bad");
  expect(() => readProfile("", "{}")).toThrow("original data");
  expect(() => savePlannerEdit("alice", {}, {}, "{}")).toThrow("Account changed");
  expect(db.getAllSync("SELECT owner,value FROM planner_local")).toEqual([
    { owner: "", value: "bad" },
  ]);
});

it("queues only changed profile fields and keeps the active draft off the server", async () => {
  const owner = "planner-user";
  const db = cloudDatabase();

  const credentials = JSON.stringify({
    base: "https://product.example",
    user: { id: owner, name: owner },
    clientId: "native",
    accessToken: "fixture",
    issuedAt: Date.now() / 1000,
    expiresIn: 3600,
  });

  vi.spyOn(SecureStore, "getItemAsync").mockResolvedValue(credentials);
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

  try {
    await restoreCloudSession();
    const original = readProfile(owner, JSON.stringify(cloudSnapshot().profile));
    const draft = decode(JSON.stringify(original));
    draft.targetW = 78;
    startRoutine(draft, null);
    saveProfile(owner, original, draft);
    expect(
      pendingBatches(db, owner).flatMap((batch) => batch.changes.map((change) => change.key)),
    ).toEqual(["field/targetW"]);
    const reopened = readProfile(owner, JSON.stringify(cloudSnapshot().profile));
    expect(reopened.active?.name).toBe("Freestyle");

    if (!reopened.active) {
      throw new Error("Expected active workout");
    }

    const batches = pendingBatches(db, owner);
    const active = { ...reopened.active, note: "still here", restUntil: 500 };
    const edited = saveActiveWorkout(owner, reopened, active);
    expect(edited.workouts).toBe(reopened.workouts);
    expect(pendingBatches(db, owner)).toEqual(batches);
    const resumed = readProfile(owner, JSON.stringify(cloudSnapshot().profile));
    expect(resumed.active).toMatchObject({ note: "still here", restUntil: 500 });
    expect(() => saveActiveWorkout(owner, resumed, { ...active, id: "other" })).toThrow("changed");
    expect(() => saveActiveWorkout("another-user", resumed, active)).toThrow("Account changed");
    expect(reopened.targetW).toBe(78);
    expect(readProfile("", "{}").active).toBeNull();
  } finally {
    db.runSync("DELETE FROM planner_local WHERE owner=?", owner);
    await signOut();
    vi.restoreAllMocks();
  }
});

it.each([0, 100, 200, 300])(
  "imports the standalone file once and keeps the SQLite edits (timestamp %i)",
  (timestamp) => {
    const path = "documents/workset-state.json";
    const file = JSON.stringify({ unit: "kg", _ts: timestamp });
    fileContents.set(path, file);

    try {
      const original = readProfile("", "{}");
      expect(original.unit).toBe("kg");
      const edited = decode(JSON.stringify(original));
      edited.targetW = 76;
      saveProfile("", original, edited);
      expect(readProfile("", "{}").targetW).toBe(76);
      expect(fileContents.get(path)).toBe(file);
    } finally {
      fileContents.delete(path);
    }
  },
);
