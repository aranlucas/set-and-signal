import { expect, it } from "vitest";
import { prescribe, substitute } from "@/domain/training/programs";
import { changes, keepChanges } from "@/domain/training/review";
import { readSession } from "@/domain/training/progression";
import { DEFAULT_APP_STATE } from "@/domain/training/default-state";
import { changeProfileUnit } from "@/domain/training/units";
import { parseStoredState } from "@/shared/lib/schemas";
import type { AppState, ExConfig, Routine } from "@/shared/lib/types";

const lift: ExConfig = { id: "0043", sets: 3, reps: 5, weight: 80, inc: 5, backups: ["1760"] };

function profile(cfg: ExConfig = lift): AppState {
  const routine: Routine = { id: "r", name: "Legs", emoji: "", ex: [cfg] };

  return { ...DEFAULT_APP_STATE, unit: "kg", workouts: [], routines: [routine] };
}

function complete(state: AppState, config: ExConfig) {
  const entry = prescribe(state, config);
  state.workouts.push({
    id: String(state.workouts.length),
    name: "Legs",
    routineId: "r",
    d: "2026-01-01",
    start: 1,
    end: 2,
    vol: 0,
    prs: [],
    entries: [{ ...entry, sets: entry.sets.map((s) => ({ ...s, done: true })) }],
  });
}

it("derives 5/3/1 from completed sessions, including a deload and cycle increment", () => {
  const cfg: ExConfig = { ...lift, program: "531", trainingMax: 100 };
  const state = profile(cfg);

  for (const top of [85, 90, 95, 60]) {
    const entry = prescribe(state, cfg);
    expect(entry.sets.at(-1)).toMatchObject({ w: top, amrap: top !== 60 });
    complete(state, cfg);
  }

  expect(prescribe(state, cfg).sets[0]).toMatchObject({ w: 68.25 });
  state.workouts.pop();
  expect(prescribe(state, cfg).sets[0]).toMatchObject({ w: 40 });
});

it("adds reps, then sets, then weight and respects an irregular stack", () => {
  const cfg: ExConfig = {
    ...lift,
    program: "triple",
    sets: 1,
    maxSets: 2,
    repsMin: 5,
    repsMax: 6,
    inc: 1,
  };

  const state = profile(cfg);
  state.gymId = "g";
  state.gyms = [
    {
      id: "g",
      name: "Gym",
      equipment: [],
      dumbbells: [],
      plates: { bar: 20, on: true, avail: [5] },
      stacks: { "0043": [80, 87, 95] },
    },
  ];

  for (const [n, r, w] of [
    [1, 5, 80],
    [1, 6, 80],
    [2, 5, 80],
    [2, 6, 80],
    [1, 5, 87],
  ]) {
    const entry = prescribe(state, cfg);
    expect(entry.sets).toHaveLength(n);
    expect(entry.sets[0]).toMatchObject({ w, r });
    complete(state, cfg);
  }

  changeProfileUnit(state, "lb");
  expect(state.gyms[0].stacks["0043"][0]).toBeCloseTo(176.37, 0);
});

it("keeps back-offs out of top set progression", () => {
  const cfg = { ...lift, backoff: 80, backoffReps: 8 };
  const entry = prescribe(profile(cfg), cfg);
  expect(entry.sets[1]).toMatchObject({ w: 64, r: 8 });
  entry.sets[0].done = true;
  expect(readSession(entry).ok).toBe(true);
});

it("round trips a pending swap and applies it only after review", () => {
  const state = profile();
  const routine = state.routines[0];
  const swap = prescribe(state, substitute(lift, "1760"));
  swap.sets[0].done = true;
  state.active = {
    id: "w",
    name: "Legs",
    d: "2026-01-01",
    start: 1,
    bw: null,
    routineId: "r",
    cur: 0,
    original: routine,
    entries: [{ ...swap, slot: 0 }],
  };
  const restored = Object.assign(profile(), parseStoredState(JSON.stringify(state)));
  const edits = changes(restored);
  expect(edits).toHaveLength(1);
  keepChanges(restored, []);
  expect(restored.routines[0].ex[0].id).toBe("0043");
  keepChanges(restored, [edits[0].key]);
  expect(restored.routines[0].ex[0]).toMatchObject({ id: "1760", reps: 5, sets: 3 });
  expect(restored.routines[0].ex[0].weight).not.toBe(80);
  expect(() => keepChanges(restored, [edits[0].key])).toThrow("Routine changed");
});
