import type { RecoveryDay } from "@/features/garmin/recovery";
import { isoOf } from "@/shared/lib/format";
import type { IsoDate, Workout } from "@/shared/lib/types";

/** Four whole weeks. The API and the connector accept at most 31 days per read. */
export const TIMELINE_DAYS = 28;

export interface TimelineDay extends RecoveryDay {
  workouts: Workout[];
  volume: number;
}

/** A calendar date moved by whole days. Noon keeps clock changes from skipping or repeating one. */
export function shiftDate(iso: IsoDate, days: number): IsoDate {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);

  return isoOf(date);
}

export const timelineDates = (end: IsoDate): IsoDate[] =>
  Array.from({ length: TIMELINE_DAYS }, (_, index) => shiftDate(end, index - TIMELINE_DAYS + 1));

/** Puts logged workouts and received values on the same dates. It only reads the log. */
export function buildTimeline(
  dates: readonly IsoDate[],
  workouts: readonly Workout[],
  received: readonly RecoveryDay[],
): TimelineDay[] {
  const values = new Map(received.map((day) => [day.date, day]));

  return dates.map((date) => {
    const logged = workouts.filter((workout) => workout.d === date);
    const day = values.get(date);

    return {
      date,
      workouts: logged,
      volume: logged.reduce((sum, workout) => sum + (workout.vol || 0), 0),
      sleepSeconds: day?.sleepSeconds ?? null,
      hrvMs: day?.hrvMs ?? null,
      restingHeartRate: day?.restingHeartRate ?? null,
    };
  });
}
