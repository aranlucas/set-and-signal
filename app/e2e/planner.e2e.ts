import { test } from "@e2e-dev/web";
import { expect } from "e2e";

test("creates a routine, schedules it and resumes the plan after reload", async ({
  app,
  screen,
  browser,
}) => {
  const tap = (name: string) => screen.getByRole("button", name, { exact: true }).click();
  await app.open("/");
  await tap("Plan");
  await tap("New routine");
  await screen.getByRole("textbox", "Routine name").fill("Friday strength");
  await tap("Add exercise");
  await screen
    .getByRole("textbox", "Search by name, equipment or muscle")
    .fill("barbell bench press");
  await tap("Add barbell bench press");
  await tap("Save routine");
  await tap("Schedule");
  // The demo can give today its own schedule on a weekly rest day.
  await tap("This date only");
  await tap("Schedule Friday strength");
  await browser.reload();
  await tap("This date only");
  await expect(screen.getByRole("button", /Remove .*Friday strength/)).toBeVisible();
  await tap("Back to plan");
  await screen.getByRole("button", /Today .*Friday strength/).click();
  await tap("Save & start workout");
  await expect(screen.getByRole("textbox", "barbell bench press, Sets 1, Reps")).toBeVisible();
});
