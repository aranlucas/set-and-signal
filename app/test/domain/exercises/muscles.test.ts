import { describe, expect, it } from "vitest";
import { exerciseMuscleSnapshot, musclesOf } from "@/domain/exercises/muscles";

describe("exerciseMuscleSnapshot", () => {
  it("creates a durable snapshot for a custom body-part exercise", () => {
    const snapshot = exerciseMuscleSnapshot({
      n: "Paused squat",
      bp: "upper legs",
      tg: "",
      sm: [],
    });

    expect(snapshot).toEqual({
      n: "Paused squat",
      bp: "upper legs",
      muscleWeights: { quadriceps: 0.4, hamstring: 0.35, gluteal: 0.25 },
    });
    expect(musclesOf(snapshot)).toEqual(snapshot.muscleWeights);
  });
});
