import { test } from "@e2e-dev/mobile";
import { describe, expect, type Screen } from "e2e";
import {
  chooseKilograms,
  discardWorkout,
  finishWorkout,
  scrollWorkoutUntilVisible,
  startWorkout,
  tap,
} from "./support";
import { runSequentially } from "../support/sequential";

// Squat appears in both A and B, so three consecutive saved workouts reach
// the deload threshold without logging the other lifts. 50 kg is above the
// bar, so a 10% deload has room to lower it: floor(50 × 0.9 / 2.5) × 2.5 = 45 kg.
const squatSet = (screen: Screen, set: number, state: string) =>
  screen.getByLabel(new RegExp(`^Squat, set ${set} of 5, ${state}`));

/** Attempts all five squat sets with 3/5/5/5/5 reps and saves the workout. */
async function missSquat(screen: Screen, kind: "A" | "B") {
  await startWorkout(screen, kind, kind === "A" ? 15 : 11);

  await tap(screen, squatSet(screen, 1, "not logged"));
  await tap(screen, squatSet(screen, 1, "5 of 5 reps"));
  await tap(screen, screen.getByText("3 reps"));
  await expect(squatSet(screen, 1, "3 of 5 reps")).toBeVisible();

  await runSequentially([2, 3, 4, 5], async (set) => {
    const pending = squatSet(screen, set, "not logged");
    await scrollWorkoutUntilVisible(screen, pending);
    await tap(screen, pending);
  });

  await finishWorkout(screen);
}

describe("progression after misses", { serial: true }, () => {
  test("sets a starting squat weight above the bar", async ({ app, screen }) => {
    await app.clearState();
    await app.open();
    await chooseKilograms(screen);

    await tap(screen, screen.getByLabel("Edit Squat weight"));
    await screen.getByRole("textbox").first().fill("50");
    await tap(screen, screen.getByText("Save weight"));
    await expect(screen.getByText("50 kg")).toBeVisible();
  });

  test("repeats the weight after a first attempted miss", async ({ screen }) => {
    await missSquat(screen, "A");

    await expect(screen.getByText("Start workout B")).toBeVisible();
    await expect(screen.getByText("50 kg")).toBeVisible();
  });

  test("repeats the weight after a second attempted miss", async ({ screen }) => {
    await missSquat(screen, "B");

    await expect(screen.getByText("Start workout A")).toBeVisible();
    await expect(screen.getByText("50 kg")).toBeVisible();
  });

  test("deloads by 10% after the third attempted miss", async ({ app, screen }) => {
    await missSquat(screen, "A");

    await expect(screen.getByText("Start workout B")).toBeVisible();
    await expect(screen.getByText("45 kg")).toBeVisible();
    await expect(screen.getByText("50 kg")).not.toBeVisible();

    await app.restart();
    await expect(screen.getByText("45 kg")).toBeVisible();
  });

  test("keeps the original weights in history", async ({ screen }) => {
    await tap(screen, screen.getByText("History"));
    await expect(screen.getByText("3 saved workouts")).toBeVisible();

    await tap(screen, screen.getByText("Workout A").first());
    await expect(screen.getByText("Details")).toBeVisible();
    await expect(screen.getByText(/50 kg/).first()).toBeVisible();
    await expect(screen.getByText(/45 kg/)).not.toBeVisible();
  });
});

describe("weights during a workout", { serial: true }, () => {
  test("an in-workout weight edit also changes the plan", async ({ app, screen }) => {
    await app.clearState();
    await app.open();
    await chooseKilograms(screen);
    await startWorkout(screen, "A", 15);

    await tap(screen, screen.getByLabel("Edit Squat weight"));
    await screen.getByRole("textbox").first().fill("47.5");
    await tap(screen, screen.getByText("Save weight"));
    await expect(screen.getByText("47.5 kg")).toBeVisible();

    // Discarding the session must not undo the plan change.
    await discardWorkout(screen);
    await expect(screen.getByText("Start workout A")).toBeVisible();
    await expect(screen.getByText("47.5 kg")).toBeVisible();
  });

  test("units stay locked until the workout ends", async ({ screen }) => {
    await startWorkout(screen, "A", 15);

    await tap(screen, screen.getByText("Settings"));
    await tap(screen, screen.getByText("Weights & equipment"));
    await expect(screen.getByText("Finish your workout to change units.")).toBeVisible();
    await tap(screen, screen.getByText("Pounds"));
    await expect(screen.getByText("20 kg").first()).toBeVisible();
    await screen.scrollUntilVisible(screen.getByText("Done"));
    await tap(screen, screen.getByText("Done"));

    await tap(screen, screen.getByText("Train"));
    await expect(screen.getByText("47.5 kg")).toBeVisible();
    await discardWorkout(screen);

    await tap(screen, screen.getByText("Settings"));
    await tap(screen, screen.getByText("Weights & equipment"));
    await expect(screen.getByText("Planned weights are converted and rounded.")).toBeVisible();
    await screen.scrollUntilVisible(screen.getByText("Done"));
    await tap(screen, screen.getByText("Done"));
  });
});
