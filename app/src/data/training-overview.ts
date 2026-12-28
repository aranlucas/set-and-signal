import { useMemo } from "react";
import type { InferOutput } from "valibot";
import type { HostedDocument } from "../domain/hosted";
import { parsePayload, trainingOverview } from "@/shared/lib/schemas";
import { isoOf } from "@/shared/lib/dates";
import { mondayWeekStart } from "../domain/calendar";
import { effectiveSessions, isLiftingDay, sessionProgress } from "@/domain/training/schedule";
import { z } from "zod";
import { localPlannerData, readHostedDraft, useCloud } from "./cloud";

const draftInfo = z.object({ active: z.object({ name: z.string() }).nullish() });

export function trainingForDate(profile: InferOutput<typeof trainingOverview>, date: string) {
  const { routines = [], week = {}, dayPlan = {}, workouts = [] } = profile;

  return sessionProgress({ routines, week, dayPlan, workouts }, date).filter(
    (session) => !session.completed,
  );
}

export function weekOverview(profile: InferOutput<typeof trainingOverview>, date: string) {
  const monday = mondayWeekStart(new Date(date + "T12:00:00"));
  const { routines = [], week = {}, dayPlan = {}, fivefoldDays, workouts = [] } = profile;
  const completed = new Map<string, number>();
  const start = isoOf(monday);
  let lifted = false;

  for (const workout of workouts) {
    if (workout.d >= start && workout.d <= date) {
      if (
        workout.d === date &&
        (workout.routineId === "fivefold-A" || workout.routineId === "fivefold-B")
      ) {
        lifted = true;
      }

      completed.set(workout.d, (completed.get(workout.d) ?? 0) + 1);
    }
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const iso = isoOf(d);
    const sessions = effectiveSessions({ routines, week, dayPlan }, iso);
    const lifting = isLiftingDay({ fivefoldDays, dayPlan }, iso);

    return { iso, planned: sessions.length + Number(lifting), completed: completed.get(iso) ?? 0 };
  });

  return { days, lifting: !lifted && isLiftingDay({ fivefoldDays, dayPlan }, date) };
}

/** Read on entry to Train and when a new account snapshot arrives. Never on set taps. */
export function useTrainingOverview(date: string) {
  const cloud = useCloud();
  const owner = cloud.user?.id ?? "";

  return useMemo(() => readOverview(owner, cloud.profile, date), [owner, cloud.profile, date]);
}

function readOverview(owner: string, profile: HostedDocument, date: string) {
  try {
    const local: unknown = JSON.parse(localPlannerData(owner) ?? "{}");
    const draft = draftInfo.parse(local).active;

    const hosted = readHostedDraft();

    const resume = draft
      ? { name: draft.name, path: "workout" }
      : hosted
        ? { name: hosted.workout.name, path: "account" }
        : undefined;

    const overview = parsePayload(trainingOverview, owner ? profile : local);

    return {
      resume,
      scheduled: resume ? [] : trainingForDate(overview, date),
      week: weekOverview(overview, date),
      account: !!owner,
    };
  } catch {
    return { error: "Couldn’t read your schedule. Open Plan to check your data." };
  }
}
