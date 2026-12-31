import { expect, it } from "vitest";
import { buildDemoState } from "@/features/home/demoSeed.js";

it("labels the kilogram-authored seed with kilograms", () => {
  expect(buildDemoState().unit).toBe("kg");
});
