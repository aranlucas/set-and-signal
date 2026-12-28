import { expect, it, vi } from "vitest";
import * as Notifications from "expo-notifications";
import { syncWorkoutNotification } from "../src/data/surfaces";
import { WorkoutNotification } from "../src/widgets/workout-notification";
import { initialState, logSet, startSession } from "../src/domain/workout";

it("recovers failed channel setup and retains successful setup across posting failures", async () => {
  const channel = vi.spyOn(Notifications, "setNotificationChannelAsync");
  const post = vi.spyOn(WorkoutNotification, "post");

  try {
    channel.mockRejectedValueOnce(new Error("Notifications unavailable"));
    const started = startSession(initialState("kg"), 1792650000000);
    await syncWorkoutNotification(started, true);
    expect(channel).toHaveBeenCalledTimes(1);
    expect(post).not.toHaveBeenCalled();

    const logged = { ...logSet(started, "squat", 0, 5, 1792650000000), rest: null };
    await syncWorkoutNotification(logged, true);
    expect(channel).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledWith(
      { title: "Workout A · 1/15 sets", status: "Next: Squat · Set 2/5", progress: 1 / 15 },
      expect.objectContaining({ id: "fivefold-workout", channelId: "workout" }),
    );

    post.mockRejectedValueOnce(new Error("Posting unavailable"));
    await syncWorkoutNotification(started, true);
    await syncWorkoutNotification(started, true);
    expect(channel).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledTimes(3);
    expect(post).toHaveBeenLastCalledWith(
      { title: "Workout A · 0/15 sets", status: "Next: Squat · Set 1/5", progress: 0 },
      expect.objectContaining({ id: "fivefold-workout" }),
    );
  } finally {
    channel.mockRestore();
    post.mockRestore();
  }
});
