import { test } from "@e2e-dev/web";
import { expect } from "e2e";

test("records a superset and cardio with a single rest between rounds", async ({
  app,
  screen,
  browser,
}) => {
  const tap = (name: string) => screen.getByRole("button", name, { exact: true }).click();

  const fill = (name: string, value: string) =>
    screen.getByRole("textbox", name, { exact: true }).fill(value);

  const addCustom = async (name: string) => {
    await tap("Add exercise");
    await tap("Custom exercise");
    await fill("Exercise name", name);
    await tap("Create exercise");
    await tap("Add " + name);
    await screen.getByRole("button", "Options", { exact: true }).last().click();
  };

  await app.open("/");
  await tap("New routine");
  await fill("Routine name", "Mixed session");
  await tap("Add exercise");
  await tap("Bench");
  await fill("barbell bench press, Sets", "2");
  await addCustom("Hollow hold");
  await tap("Timed");
  await fill("Hollow hold, Sets", "1");
  await tap("Pair with previous");
  await tap("Close");
  await addCustom("Bike intervals");
  await tap("Cardio");
  await fill("Bike intervals, Sets", "1");
  await fill("Bike intervals, Minutes", "12");
  await fill("Bike intervals, km/h", "7.5");
  await tap("Save routine");
  await tap("Schedule");
  // The demo can give today its own schedule on a weekly rest day.
  await tap("This date only");
  await tap("Schedule Mixed session");
  await tap("Back to plan");
  await screen.getByRole("button", /Today .*Mixed session/).click();
  await expect(screen.getByText("Superset · 1 of 2")).toBeVisible();
  await tap("Save & start workout");
  await tap("Quick log");
  const rest = screen.getByRole("button", /^Rest · /);
  await screen.getByRole("button", /^barbell bench press, 1,/).click();
  await expect(rest).toHaveCount(0);
  await tap("Hollow hold, 1, 45 sec");
  await expect(rest).toBeVisible();
  await browser.reload();
  await expect(screen.getByText("Superset · 2 of 2")).toBeVisible();
  await tap("Quick log");
  await screen.getByRole("button", /^barbell bench press, 2,/).click();
  await tap("Bike intervals, 1, 12 min · 7.5 km/h");
  await expect(rest).toHaveCount(0);
  await tap("Finish");
  await tap("Finish workout");
  await expect(screen.getByText(/12 min @ 7.5 km\/h/)).toBeVisible();
});

test("opens a single day from Train and uses my regular 5×5 days for a weekly draft", async ({
  app,
  browser,
  screen,
}) => {
  const tap = (name: string) => screen.getByRole("button", name, { exact: true }).click();
  await app.open("/");
  await screen
    .getByRole("button", /^Open schedule for /)
    .first()
    .click();
  await tap("Rest day");
  await screen.getByRole("checkbox", "Repeat every Tuesday").click();
  await screen.getByRole("checkbox", "Repeat every Thursday").click();
  await browser.reload();
  await expect(screen.getByRole("button", "Reset to weekly plan")).toBeVisible();
  await tap("Train");
  await tap("Plan with AI");
  await tap("Weekly plan");
  await expect(screen.getByText(/Draft a weekly plan for Tuesday, Thursday in kg/)).toBeVisible();
});

test("suggests a weekly rotation and keeps the user's own instructions when switching modes", async ({
  app,
  screen,
}) => {
  const tap = (name: string) => screen.getByRole("button", name, { exact: true }).click();
  await app.open("/");
  await tap("Plan with AI");
  await tap("Weekly plan");
  const goal = screen.getByRole("textbox", "Goals, equipment and time");
  expect(await goal.inputValue()).toContain("Alternate 5×5 workouts A and B");

  for (const day of ["Monday", "Wednesday", "Friday"]) {
    await screen.getByRole("checkbox", "Repeat every " + day).click();
  }

  await expect(screen.getByText("Choose at least one training day.")).toBeVisible();
  await expect(
    screen.getByText("Complete the workout details above to copy a prompt."),
  ).toBeVisible();
  await screen.getByRole("checkbox", "Repeat every Saturday").click();
  await goal.fill("Kettlebells outdoors for 30 minutes.");
  await tap("One workout");
  await expect(goal).toHaveValue("Kettlebells outdoors for 30 minutes.");
  await tap("Weekly plan");
  await expect(
    screen.getByText(/Draft a weekly plan for Saturday in kg\. Kettlebells/),
  ).toBeVisible();
});

test("reviews, edits, starts and resumes an MCP draft without changing a saved routine", async ({
  app,
  screen,
  browser,
}) => {
  const tap = (name: string) => screen.getByRole("button", name, { exact: true }).click();
  const stored = () => browser.evaluate(() => localStorage.getItem("gym_state_v1"));
  await app.open("/");
  await tap("Plan with AI");
  await tap("MCP assistant");
  const before = await stored();

  await screen.getByRole("textbox", "Program JSON").fill(
    JSON.stringify({
      sanitized: {
        routines: [
          {
            id: "fivefold-A",
            name: "Easy day",
            ex: [{ id: "0043", sets: 2, reps: 5, weight: 30 }],
          },
        ],
        week: { "1": [{ routineId: "fivefold-A", start: "07:00" }] },
      },
    }),
  );
  await tap("Review plan");
  await tap("Edit draft Easy day");
  await screen.getByRole("checkbox", "Repeat every Wednesday").click();
  await screen.getByRole("textbox", "barbell full squat, Reps").fill("4");
  await tap("Update draft");
  await expect(screen.getByText("Mon 07:00 · Wed", { exact: true })).toBeVisible();
  await expect(screen.getByText("2 × 4 reps · 30 kg", { exact: true })).toBeVisible();
  expect(await stored()).toBe(before);

  await tap("Save & start workout");
  await tap("Quick log");
  await tap("barbell full squat, 1, 30 kg × 4 reps");
  const notes = screen.getByRole("textbox", "Workout notes");
  await notes.fill("Left a rep in reserve");
  await browser.reload();
  await expect(notes).toHaveValue("Left a rep in reserve");
  await expect(screen.getByText("1 / 2 sets logged", { exact: true })).toBeVisible();
  await tap("Train");
  await tap("Resume workout");
  await tap("Finish");
  await tap("Finish workout");
  await expect(screen.getByText("1 set · 120 kg lifted", { exact: true })).toBeVisible();
  await browser.reload();
  await expect(screen.getByText("30×4", { exact: true })).toBeVisible();
  await tap("View history");
  await expect(screen.getByRole("button", /^Easy day .*1 set$/)).toBeVisible();
});
