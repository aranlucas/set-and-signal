import { describe, expect, it } from "vitest";
import { estimateSessionMinutes } from "../src/domain/training/session-planner";
import { supersetUnits } from "../src/domain/training/history";
import { trainingForDate, weekOverview } from "../src/data/training-overview";
import { initialState } from "../src/domain/workout";
import { decode, recordRoutineSet, startEntry } from "../src/planner/model";
import { addProgram, editProgram, reviewProgram } from "../src/planner/program-draft";
import {
  copyRoutine,
  liftingRoutine,
  removeRoutine,
  routineDays,
  saveRoutine,
  supersetLabels,
  togglePair,
  validTarget,
} from "../src/planner/routine-draft";
import type { ActiveWorkout, AppState, Routine } from "../src/shared/lib/types";
import { requireValue } from "./support/require-value";

const monday = "2026-12-28";
const squat = { id: "0043", sets: 5, reps: 5, weight: 65 };
const custom = { id: "day-a", name: "Strength", emoji: "", ex: [squat] };

function fixture(): AppState {
  return decode(
    JSON.stringify({
      routines: [custom, { ...custom, id: "day-b", name: "Press" }],
      week: {
        1: [
          { routineId: "day-a", start: "07:15", label: "Main" },
          { routineId: "day-b" },
          { routineId: "day-a", start: "17:30" },
        ],
        3: [{ routineId: "day-b" }],
      },
      dayPlan: {
        "2026-12-30": { rest: true },
        "2026-12-31": { sessions: [{ routineId: "day-a" }] },
      },
    }),
  );
}

describe("weekly plans", () => {
  it("removes only the deleted routine's slots, preserving deliberately empty dates", () => {
    const state = fixture();
    state.dayPlan[monday] = { sessions: [] };
    expect(() => removeRoutine(state, { ...custom, name: "Old" })).toThrow("changed");
    removeRoutine(state, custom);
    expect(state.routines.map((r) => r.id)).toEqual(["day-b"]);
    expect(state.week[1]).toEqual([{ routineId: "day-b" }]);
    expect(state.dayPlan).toEqual({ [monday]: { sessions: [] }, "2026-12-30": { rest: true } });
    expect(trainingForDate(state, monday)).toEqual([]);
  });

  it("will not undo a schedule change from another device while editing", () => {
    const state = fixture();
    const days = routineDays(state, custom.id);
    state.week[4] = [{ routineId: custom.id }];
    const before = structuredClone(state);
    expect(() => saveRoutine(state, { ...custom, name: "Edited" }, [5], custom, days)).toThrow(
      "schedule changed",
    );
    expect(state).toEqual(before);
  });

  it("retains duplicate sessions, times, unrelated routines and date overrides", () => {
    const state = fixture();
    const saved = structuredClone(state);
    const changed = { ...custom, name: "Main lifts" };

    saveRoutine(state, changed, [1, 3, 5], custom);
    expect(state.week[1]).toEqual(saved.week[1]);
    expect(state.week[3]).toEqual([{ routineId: "day-b" }, { routineId: "day-a" }]);
    expect(state.week[5]).toEqual([{ routineId: "day-a" }]);
    expect(routineDays(state, custom.id)).toEqual([1, 3, 5]);
    expect(trainingForDate(state, "2026-12-30")).toEqual([]);
    expect(trainingForDate(state, "2026-12-31")[0].routine.name).toBe("Main lifts");
    saveRoutine(state, changed, [], changed);
    expect(state.week[1]).toEqual([{ routineId: "day-b" }]);
    expect(state.dayPlan).toEqual(saved.dayPlan);
    expect(() => saveRoutine(state, custom, [2], custom)).toThrow("changed");
    expect(() => saveRoutine(state, custom, [])).toThrow("changed");
  });

  it("shows scheduled occurrences once, counts custom sessions and honors rest across a year boundary", () => {
    const state = fixture();

    const profile: Parameters<typeof weekOverview>[0] = {
      ...state,
      fivefoldDays: [1, 3, 5],
      workouts: [
        { d: "2026-12-27", routineId: null },
        { d: monday, routineId: "day-a" },
        { d: monday, routineId: null },
        { d: "2027-01-01", routineId: "day-b" },
      ],
    };

    const remaining = trainingForDate(profile, monday);
    expect(remaining.map((s) => s.key)).toEqual(["day-b:1", "day-a:2"]);
    const week = weekOverview(profile, monday);
    expect(week.lifting).toBe(true);
    expect(week.days[0]).toEqual({ iso: monday, planned: 4, completed: 2 });
    expect(week.days[2].planned).toBe(0);
    expect(week.days[4]).toEqual({ iso: "2027-01-01", planned: 1, completed: 0 });
  });

  it("keeps A and B copies independent from the 5×5 rotation and converts loads", () => {
    const state = initialState("lb");
    const a = liftingRoutine(state, "A", "lb");
    const b = liftingRoutine(state, "B", "kg");
    expect(a.ex.map((e) => e.id)).toEqual(["0043", "0025", "0027"]);
    expect(a.ex.map((e) => e.sets)).toEqual([5, 5, 5]);
    expect(b.ex.map((e) => e.sets)).toEqual([5, 5, 1]);
    expect(b.ex[2].weight).toBeCloseTo(40.82);
    const copied = copyRoutine({ ...a, prog: "fivefold" });
    expect(copied.prog).toBe("linear");
    expect(copied.id).not.toBe(a.id);
    copied.ex[0].weight = 10;
    expect(a.ex[0].weight).toBe(45);
    expect(state.plans.squat.weight).toBe(45);
  });

  it("requires a target for each mode and whole-number sets", () => {
    expect(validTarget({ ...squat, sets: 1.5 })).toBe(false);
    expect(validTarget({ ...squat, reps: undefined })).toBe(false);
    expect(validTarget({ id: "0685", mode: "cardio", min: 12, speed: 8, sets: 1 })).toBe(true);
    expect(validTarget({ id: "0685", mode: "time", sec: 0, sets: 1 })).toBe(false);
    expect(validTarget({ ...squat, repsMin: 8, repsMax: 6 })).toBe(false);
  });
});

describe("AI and MCP drafts", () => {
  it("edits a preview in isolation and appends it exactly once with new IDs", () => {
    const state = fixture();

    const sanitized = {
      routines: [custom],
      week: { "1": [{ routineId: custom.id, start: "08:30" }] },
    };

    const preview = reviewProgram({ sanitized }, "lb");
    const added = preview.routines[0];
    expect(added.id).not.toBe(custom.id);
    const edited = editProgram(preview, { ...added, name: "Easy day" }, [1, 5]);
    expect(preview.routines[0].name).toBe("Strength");
    expect(preview.week[5]).toBeUndefined();
    expect(state).toEqual(fixture());

    addProgram(state, edited);
    expect(state.routines.map((r) => r.name)).toEqual(["Strength", "Press", "Easy day"]);
    expect(state.week[1]?.at(-1)).toEqual({ routineId: added.id, start: "08:30" });
    expect(state.week[5]).toEqual([{ routineId: added.id }]);
    expect(state.dayPlan).toEqual(fixture().dayPlan);
    expect(() => addProgram(state, edited)).toThrow("changed");
    expect(() => addProgram({ ...fixture(), unit: "kg" }, edited)).toThrow("units");
  });

  it("rejects unknown IDs, invalid loads and dates, mismatched units, bad links and privileged progression", () => {
    for (const cfg of [
      { ...squat, id: "not-real" },
      { ...squat, id: "constructor" },
      { ...squat, weight: -1 },
      { ...squat, sets: 13 },
      { ...squat, sets: 2.5 },
      { ...squat, mode: "cardio", min: 15 },
      { ...squat, prog: "fivefold" },
    ]) {
      expect(() => reviewProgram({ routines: [{ ...custom, ex: [cfg] }] }, "lb")).toThrow();
    }

    expect(() => reviewProgram({ routines: [custom], unit: "kg" }, "lb")).toThrow("uses kg");
    expect(() => reviewProgram({ routines: [custom, custom] }, "lb")).toThrow("unique");
    expect(() =>
      reviewProgram(
        { routines: [custom], week: { "1": [{ routineId: custom.id, start: "25:00" }] } },
        "lb",
      ),
    ).toThrow("valid time");
    expect(() =>
      reviewProgram({ routines: [custom], week: { "3": [{ routineId: "other" }] } }, "lb"),
    ).toThrow("this draft");
    expect(() => reviewProgram({ routines: [custom], week: { "8": [] } }, "lb")).toThrow();
  });

  it("honors a lighter prescription even with heavier workout history and a confirmed load", () => {
    const state = fixture();
    state.exWeights[squat.id] = { w: 200, d: monday };
    state.workouts.push({
      id: "record",
      name: "Another day",
      start: 1,
      end: 2,
      d: monday,
      prs: [],
      vol: 250,
      routineId: "day-b",
      entries: [{ id: squat.id, sets: [{ r: 2, w: 125, done: true }] }],
    });
    const draft = reviewProgram({ routines: [custom], summary: "Light day" }, "lb");
    const item = draft.routines[0];
    const entry = startEntry(state, item.ex[0], item);
    expect(entry.sets[0]).toEqual({ w: 65, r: 5, done: false });
    const linear = startEntry(state, squat, { ...custom, prog: "linear" });
    expect(linear.sets).toEqual(entry.sets);
    expect(startEntry(state, { ...squat, weight: 0 }, custom).sets[0]).toEqual({
      w: 0,
      r: 5,
      done: false,
    });
  });
});

it("joins and splits supersets without breaking the other pairs or editing saved targets", () => {
  const saved = ["a", "a", "b", "b"].map((sg) => ({ ...squat, sg, sets: 3 }));
  const joined = togglePair(saved, 2);
  expect(supersetUnits(joined)).toEqual([[0, 1, 2, 3]]);
  expect(supersetLabels(joined).get(1)).toBe("Superset · 2 of 4");
  const split = togglePair(joined, 2);
  expect(supersetUnits(split)).toEqual([
    [0, 1],
    [2, 3],
  ]);
  expect(supersetLabels(split).get(2)).toBe("Superset 2 · 1 of 2");
  const single = togglePair(split, 1);
  expect(single[0].sg).toBeUndefined();
  expect(single[1].sg).toBeUndefined();
  expect(supersetUnits(single)).toEqual([[0], [1], [2, 3]]);
  expect(saved.map((cfg) => cfg.sg)).toEqual(["a", "a", "b", "b"]);
  expect(estimateSessionMinutes(saved, 90) - estimateSessionMinutes(joined, 90)).toBe(3);
});

it("rests only after a whole superset round, in either order and with uneven set counts", () => {
  const state = fixture();

  const entries = [3, 2, 1].map((sets, i) =>
    startEntry(state, { ...squat, sets, sg: "pair", id: ["0043", "0025", "0027"][i] }, custom),
  );

  const active: ActiveWorkout = {
    id: "pairing",
    d: monday,
    name: "Strength",
    start: 100,
    bw: null,
    cur: 0,
    routineId: custom.id,
    entries,
  };

  const done = { ...entries[0].sets[0], done: true };
  const first = recordRoutineSet(active, 2, 0, done, 90, 100);
  expect(first.restUntil).toBe(0);
  const second = recordRoutineSet(first, 0, 0, done, 90, 200);
  expect(second.restUntil).toBe(0);
  const round = recordRoutineSet(second, 1, 0, done, 90, 300);
  expect(round.restUntil).toBe(90300);
  const fourth = recordRoutineSet(round, 0, 1, done, 90, 400);
  expect(fourth.restUntil).toBe(0);
  const fifth = recordRoutineSet(fourth, 1, 1, done, 90, 500);
  expect(fifth.restUntil).toBe(90500);
  expect(recordRoutineSet(fifth, 0, 2, done, 90, 600).restUntil).toBe(0);
});

it("isolates set changes and clears the rest timer on the last set", () => {
  const state = fixture();
  const routine: Routine = { ...custom, prog: "off" };
  const entry = startEntry(state, { ...squat, sets: 1 }, routine);

  const active: ActiveWorkout = {
    id: "record",
    d: monday,
    name: "Strength",
    start: 100,
    bw: null,
    cur: 0,
    routineId: custom.id,
    entries: [entry, { ...entry, id: "0025" }],
  };

  const done = { ...requireValue(entry.sets[0]), done: true };
  const logged = recordRoutineSet(active, 0, 0, done, 90, 100);
  expect(logged.restUntil).toBe(90100);
  expect(logged.entries[1]).toBe(active.entries[1]);
  expect(active.entries[0].sets[0].done).toBe(false);
  const edited = recordRoutineSet(logged, 0, 0, { ...done, r: 4 }, 90, 200);
  expect(edited.restUntil).toBe(90100);
  expect(recordRoutineSet(logged, 1, 0, done, 90, 500).restUntil).toBe(0);
  expect(recordRoutineSet(logged, 0, 0, entry.sets[0], 90, 300).restUntil).toBe(0);
});
