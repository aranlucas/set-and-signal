import { expect, it } from "vitest";
import { workoutsToCsv } from "@/features/settings/export-csv";
import {
  matchExercise,
  mergeImport,
  parseImport,
  parseWorkoutCSV,
} from "@/features/settings/import-csv";
import type { AppState, Workout } from "@/shared/lib/types";

const header = "title,start_time,end_time,exercise_title,set_index,reps";
const morning = "Lift,2026-08-20 07:00:12,2026-08-20 07:30:00,Squat,1,5";
const night = "Lift,2026-08-20 23:50:00,2026-08-21 00:15:30,Squat,1,8";
const nextDay = "Lift,2026-08-21 06:00:00,2026-08-21 06:30:00,Squat,1,9";

it("groups sets by session and keeps overnight finishes on the following date", () => {
  const parsed = parseWorkoutCSV(
    [
      header,
      nextDay,
      night,
      morning,
      "Lift,2026-08-20 23:50:00,2026-08-21 00:15:30,Squat,2,6",
    ].join("\n"),
  );

  expect(parsed).toMatchObject({
    from: "2026-08-20",
    to: "2026-08-21",
    workouts: [
      { start: new Date(2026, 7, 20, 7, 0, 12).getTime(), entries: [{ sets: [{ r: 5 }] }] },
      {
        d: "2026-08-20",
        start: new Date(2026, 7, 20, 23, 50).getTime(),
        end: new Date(2026, 7, 21, 0, 15, 30).getTime(),
        entries: [{ sets: [{ r: 8 }, { r: 6 }] }],
      },
      { d: "2026-08-21", entries: [{ sets: [{ r: 9 }] }] },
    ],
  });
});

it("fills a missing same-day session in order and skips both on a fresh retry", () => {
  const state = { workouts: new Array<Workout>(), customEx: [], bodyweight: [], exWeights: {} };
  const csv = [header, night, morning].join("\n");
  mergeImport(state, parseWorkoutCSV([header, nextDay, night].join("\n")));
  expect(mergeImport(state, parseWorkoutCSV(csv))).toEqual({ added: 1, skipped: 1 });
  expect(mergeImport(state, parseWorkoutCSV(csv))).toEqual({ added: 0, skipped: 2 });
  expect(state.workouts.map((workout) => new Date(workout.start).getHours())).toEqual([7, 23, 6]);
});

const lift = (id: string, start: Date, end: Date): Workout => ({
  id,
  d: "2026-08-20",
  name: "Lift",
  routineId: null,
  start: start.getTime(),
  end: end.getTime(),
  entries: [{ id: "0043", sets: [{ w: 50, r: 5, done: true }] }],
  prs: [],
  vol: 250,
});

it("preserves same-day sessions and their durations in the app's own CSV", () => {
  const early = lift("a", new Date(2026, 7, 20, 7), new Date(2026, 7, 20, 8));
  const late = lift("b", new Date(2026, 7, 20, 23, 50), new Date(2026, 7, 21, 0, 15, 30));
  const csv = workoutsToCsv({ workouts: [early, late], unit: "lb" }, () => "Squat");
  expect(parseWorkoutCSV(csv)).toMatchObject({
    workouts: [
      { start: early.start, end: early.end },
      { start: late.start, end: late.end },
    ],
  });
});

it("keeps the existing day when a legacy CSV supplies no session time", () => {
  const state = { workouts: new Array<Workout>(), customEx: [], bodyweight: [], exWeights: {} };
  mergeImport(state, parseWorkoutCSV([header, morning].join("\n")));
  expect(mergeImport(state, parseWorkoutCSV("date,exercise,reps\n2026-08-20,Squat,5"))).toEqual({
    added: 0,
    skipped: 1,
  });
});

it("keeps the later load suggestion when backfilling a morning session", () => {
  const state = { workouts: new Array<Workout>(), customEx: [], bodyweight: [], exWeights: {} };
  const columns = "date,exercise,weight_lb,reps\n";
  mergeImport(state, parseWorkoutCSV(columns + "2026-08-20 19:00,Squat,80,5"));
  mergeImport(state, parseWorkoutCSV(columns + "2026-08-20 07:00,Squat,50,5"));
  expect(state.exWeights).toMatchObject({ "0043": { w: 80 } });
});

it("reuses existing custom exercise identities when an updated file adds sessions", () => {
  const state: Pick<AppState, "workouts" | "customEx" | "bodyweight" | "exWeights"> = {
    workouts: [],
    customEx: [],
    bodyweight: [],
    exWeights: {},
  };

  const first = "Date,Exercise,Weight,Reps\n2026-05-03,My Odd Lift,50,6";
  mergeImport(state, parseWorkoutCSV(first));
  const later = parseWorkoutCSV(first + "\n2026-05-04,MY ODD LIFT,55,5");
  mergeImport(state, later);
  expect(state.customEx).toHaveLength(1);
  const id = state.customEx[0].id;
  expect(state.workouts.map((workout) => workout.entries[0].id)).toEqual([id, id]);
  expect(state.exWeights[id]).toMatchObject({ w: 55 });
});

it.each([
  ["Bench Press (Smith Machine)", "0748"],
  ["Smith Machine Bench Press", "0748"],
  ["Squat (Smith Machine)", "0770"],
  ["bent-over row", "0027"],
  ["OHP", "0091"],
])("matches the equipment and alias in %s", (name, id) => {
  expect(matchExercise(name)).toBe(id);
});

it("converts weigh-ins using their row units and reports the correct source", () => {
  const csv = "Date,Weight,Weight Unit\n2026-06-01,80,kg";
  expect(parseImport(csv, { unit: "lb" })).toMatchObject({
    kind: "bodyweight",
    source: "CSV",
    fileUnit: "kg",
    converted: true,
    bodyweight: [{ w: 176.4 }],
  });
  expect(parseImport(csv + "\n2026-06-02,170,lbs", { unit: "kg" })).toMatchObject({
    source: "CSV",
    mixedUnits: true,
    converted: true,
    bodyweight: [{ w: 80 }, { w: 77.1 }],
  });
  expect(parseImport("Date,Weight\n2026-06-01,80", { unit: "lb" })).toMatchObject({
    source: "CSV",
    converted: false,
    bodyweight: [{ w: 80 }],
  });
});

it("uses each Apple Health record's own unit", () => {
  const xml =
    '<Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="80" startDate="2026-06-01 07:00:00 +0000"/>' +
    '<Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="170" startDate="2026-06-02 07:00:00 +0000"/>';

  expect(parseImport(xml, { unit: "lb" })).toMatchObject({
    source: "Apple Health",
    bodyweight: [{ w: 176.4 }, { w: 170 }],
  });
});

it("distinguishes a timed set from a failed lift and the duration of its workout", () => {
  const workout: Workout = {
    ...lift("history", new Date(2026, 7, 20, 7), new Date(2026, 7, 20, 7, 30)),
    entries: [
      { id: "Hold Test", sets: [{ done: true, sec: 45, w: 10 }] },
      { id: "Squat", sets: [{ done: true, w: 100, r: 0 }] },
      { id: "Treadmill", sets: [{ done: true, min: 15, speed: 8 }] },
    ],
  };

  const csv = workoutsToCsv({ unit: "kg", workouts: [workout] }, (id) => id);
  expect(parseWorkoutCSV(csv, { unit: "lb" })).toMatchObject({
    workouts: [
      {
        entries: [
          { sets: [{ sec: 45, w: 22 }] },
          { sets: [{ r: 0, w: 220.5 }] },
          { sets: [{ min: 15, speed: 8 }] },
        ],
      },
    ],
  });
});

it("counts rows dropped for a missing date or exercise so the import summary can show them", () => {
  const parsed = parseWorkoutCSV(
    [header, morning, "Lift,,,Squat,2,5", "Lift,2026-08-20 07:00:12,,,3,5"].join("\n"),
  );

  expect(parsed).toMatchObject({ kind: "workouts", sets: 1, skipped: 2 });
});
