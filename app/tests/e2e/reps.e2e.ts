import { test } from "@e2e-dev/mobile";
import { expect } from "e2e";
import { chooseKilograms, startWorkout, tap } from "./support";

test("a zero-rep attempt and a cleared set stay distinct across restarts", async ({
  app,
  screen,
}) => {
  await app.clearState();
  await app.open();
  await chooseKilograms(screen);
  await startWorkout(screen, "A", 15);
  const empty = screen.getByLabel(/^Squat, set 1 of 5, not logged/);
  const missed = screen.getByLabel(/^Squat, set 1 of 5, 0 of 5 reps/);
  await tap(screen, empty);
  await tap(screen, screen.getByLabel(/^Squat, set 1 of 5, 5 of 5 reps/));
  await tap(screen, screen.getByText("0 reps"));
  await expect(missed).toBeVisible();
  await app.restart();
  await expect(missed).toBeVisible();
  await expect(screen.getByText("1 / 15 sets")).toBeVisible();

  await tap(screen, missed);
  await tap(screen, screen.getByText("Clear set"));
  await expect(empty).toBeVisible();
  await app.restart();
  await expect(screen.getByText("0 / 15 sets")).toBeVisible();
  await expect(empty).toBeVisible();
  await expect(screen.getByLabel(/^Squat, set 2 of 5, not logged/)).toBeVisible();
});
