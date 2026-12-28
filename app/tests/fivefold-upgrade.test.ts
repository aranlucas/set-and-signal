import { expect, it } from "vitest";
import { createStorage } from "../src/data/storage";
import { parseBackup } from "../src/domain/backup";
import { finishSession, logSet } from "../src/domain/workout";
import backup from "./e2e/fixtures/backup-1.3.2.json";
import { createSqliteAdapter } from "./support/sqlite";

// Generated with Fivefold 1.3.2 (df1a062), after A and a missed first squat in B.
it("upgrades the split Fivefold database and progresses offline exactly once", () => {
  const { database } = createSqliteAdapter();
  database.execSync(`
    CREATE TABLE app_state (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
    CREATE TABLE workouts (id TEXT PRIMARY KEY, finished_at REAL NOT NULL, json TEXT NOT NULL);
    PRAGMA user_version = 1;
  `);
  database.runSync(
    "INSERT INTO app_state VALUES (1, ?)",
    JSON.stringify({ ...backup, history: [] }),
  );

  for (const workout of backup.history) {
    database.runSync(
      "INSERT INTO workouts VALUES (?, ?, ?)",
      workout.id,
      workout.finishedAt,
      JSON.stringify(workout),
    );
  }

  const reopen = () =>
    createStorage((name) => {
      expect(name).toBe("fivefold.db");

      return database;
    });

  const first = reopen();
  const resumed = first.loadState();
  expect(resumed).toEqual(parseBackup(JSON.stringify(backup)));
  expect(resumed.active?.exercises[0].sets).toEqual([0, null, null, null, null]);
  first.saveState(logSet(resumed, "squat", 0, null));

  const second = reopen();
  let state = second.loadState();
  expect(state.active?.exercises[0].sets[0]).toBeNull();

  for (let index = 0; index < 5; index++) {
    state = logSet(state, "squat", index, 5);
  }

  second.saveState(finishSession(state));
  const finished = reopen().loadState();
  expect(finished.next).toBe("A");
  expect(finished.plans.squat.weight).toBe(25);
  expect(finished.history).toEqual([
    expect.objectContaining({ kind: "B", notes: "Offline B" }),
    ...backup.history,
  ]);
  expect(reopen().loadState()).toEqual(finished);
});
