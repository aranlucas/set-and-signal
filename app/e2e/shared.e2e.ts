import { test } from "@e2e-dev/web";
import { expect } from "e2e";

test("the shared app keeps logged sets across reload and tab changes", async ({
  app,
  browser,
  screen,
}) => {
  await app.open("/");
  await screen.getByRole("button", "Edit Squat weight").click();
  const load = screen.getByRole("textbox", "Total weight, including bar");
  await load.fill("95");
  await screen.getByRole("button", "Save weight").click();
  await screen.getByRole("button", "Start workout A", { exact: true }).click();
  await screen.getByRole("button", /^Squat, set 1 of 5, not logged/).click();
  await expect(screen.getByText("1 / 15 sets", { exact: true })).toBeVisible();
  await browser.reload();
  await expect(screen.getByText("1 / 15 sets", { exact: true })).toBeVisible();

  const tap = (name: string) => screen.getByRole("button", name, { exact: true }).click();
  await tap("Plan");
  await expect(screen.getByText("Your training account", { exact: true })).toBeVisible();
  await tap("History");
  await expect(screen.getByText("0 saved workouts", { exact: true })).toBeVisible();
  await tap("Progress");
  await tap("Settings");
  await tap("Train");
  await expect(screen.getByText("1 / 15 sets", { exact: true })).toBeVisible();
  await tap("Quick log");
  const firstSet = screen.getByRole("button", "Squat, 1, 95 lb × 5", { exact: true });
  await expect(firstSet).toBeVisible();
  await expect(firstSet).toHaveAttribute("aria-pressed", "true");
  await tap("Finish");
  await tap("Save workout");
  await browser.reload();
  await tap("History");
  await expect(screen.getByText("1 saved workout", { exact: true })).toBeVisible();
});

test("Expo UI keeps appearance and workout preferences after reload", async ({
  app,
  screen,
  browser,
}) => {
  const tap = (name: string) => screen.getByRole("button", name, { exact: true }).click();
  await app.open("/");
  const host = browser.locator("#root > [data-theme]");
  await expect(host).toHaveAttribute("data-theme", "dark");
  await tap("Settings");
  await screen.getByRole("button", /^Appearance/).click();
  await tap("Light");
  await tap("Done");
  await screen.getByRole("button", /^Rest & focus/).click();
  const haptics = screen.getByRole("switch", "Haptic feedback");
  await haptics.click();
  await tap("Done");
  await browser.reload();
  await expect(host).toHaveAttribute("data-theme", "light");
  await tap("Settings");
  await screen.getByRole("button", /^Rest & focus/).click();
  await expect(haptics).not.toBeChecked();
});
