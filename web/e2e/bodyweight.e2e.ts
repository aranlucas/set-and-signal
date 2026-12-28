import { test } from "@e2e-dev/web";
import { expect } from "e2e";
import * as v from "valibot";

const storedProfile = v.object({
  unit: v.picklist(["kg", "lb"]),
  bodyweight: v.array(v.object({ w: v.number() })),
});

// The shipped offline demo is a supported user journey. No mocked store or API:
// drive the form, reload the built app, then convert the saved record's units.
test("records body weight durably and converts it when units change", async ({
  app,
  browser,
  screen,
}) => {
  await app.open("/#/home/bodyweight");
  await expect(
    screen.getByRole("heading", "Log body weight", { exact: true, level: 3 }),
  ).toBeVisible();
  const slider = screen.getByRole("group", "Weight in kg").getByRole("slider");
  const initial = await slider.getAttribute("aria-valuenow");
  const weight = String(Number((Number(initial) + 0.1).toFixed(1)));
  await screen.getByRole("button", "plus 0.1 kg", { exact: true }).tap();
  await expect(slider).toHaveAttribute("aria-valuenow", weight);
  await screen.getByRole("button", { name: "Save", exact: true }).click();
  await expect(screen.getByText("Weight saved", { exact: true })).toBeVisible();

  const before = v.parse(
    storedProfile,
    JSON.parse(await browser.evaluate(() => localStorage.getItem("gym_state_v1") ?? "{}")),
  );

  const saved = v.parse(v.number(), before.bodyweight.at(-1)?.w);

  expect(saved).toBeGreaterThan(0);
  expect(saved).toBe(Number(weight));
  await app.open("/#/home/bodyweight");
  await browser.reload();
  await expect(screen.getByText("Recent weigh-ins", { exact: true })).toBeVisible();
  await expect(
    // Earlier weigh-ins can have the same weight. Verify the newest record.
    browser
      .locator('ol[aria-label="Recent weigh-ins"] > li:first-child b')
      .filter({ hasText: `${saved} kg` }),
  ).toBeVisible();
  await app.open("/#/settings");
  await screen.getByRole("button", { name: "lb", exact: true }).click();
  await app.open("/#/settings");
  await browser.reload();
  await expect(screen.getByRole("button", { name: "lb", pressed: true })).toBeVisible();

  const converted = v.parse(
    storedProfile,
    JSON.parse(await browser.evaluate(() => localStorage.getItem("gym_state_v1") ?? "{}")),
  );

  const pounds = v.parse(v.number(), converted.bodyweight.at(-1)?.w);

  expect(converted.unit).toBe("lb");
  expect(pounds).toBeCloseTo(saved / 0.45359237, 0);
});
