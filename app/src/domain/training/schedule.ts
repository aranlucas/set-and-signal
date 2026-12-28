import { weekdayOf } from "@/shared/lib/dates.js";
import type { AppState, DaySession, Id, IsoDate, Routine, Weekday } from "@/shared/lib/types.js";

type ScheduleState = Pick<AppState, "dayPlan" | "routines" | "week">;

type ScheduleProgress = ScheduleState & { workouts: { d: IsoDate; routineId?: Id | null }[] };

function validSessions(appState: ScheduleState, sessions: DaySession[] | undefined): DaySession[] {
  if (!sessions?.length) {
    return [];
  }

  const validIds = new Set(appState.routines.map((routine) => routine.id));

  return sessions.filter((session) => validIds.has(session.routineId));
}

/** Weekly 5×5 days are reminders. Only a finished 5×5 advances the rotation. */
export function isLiftingDay(state: Pick<AppState, "fivefoldDays" | "dayPlan">, iso: IsoDate) {
  return (
    !state.dayPlan[iso]?.rest &&
    !!state.fivefoldDays?.includes(weekdayOf(new Date(iso + "T12:00:00")))
  );
}

function weekSessions(appState: ScheduleState, weekday: Weekday): DaySession[] {
  return validSessions(appState, appState.week[weekday]);
}

/** Ordered planned sessions for `iso` (empty when rest). */
export function effectiveSessions(appState: ScheduleState, iso: IsoDate): DaySession[] {
  const override = appState.dayPlan[iso];

  if (override !== undefined) {
    if (override.rest) {
      return [];
    }

    const sessions = validSessions(appState, override.sessions);

    if (sessions.length || !override.sessions?.length) {
      return sessions;
    }
    // Use the weekly schedule when all override routines have been deleted.
  }

  const weekday = weekdayOf(new Date(`${iso}T12:00:00`));

  return weekSessions(appState, weekday);
}

export function effectiveRoutineIds(appState: ScheduleState, iso: IsoDate): Id[] {
  return effectiveSessions(appState, iso).map((session) => session.routineId);
}

/** First planned routine id for `iso`, or null when rest / none. */
export function effectiveRoutineId(appState: ScheduleState, iso: IsoDate): Id | null {
  return effectiveRoutineIds(appState, iso)[0] ?? null;
}

/** First planned routine object for `iso` (convenience for single-CTA flows). */
export function effectiveRoutine(appState: ScheduleState, iso: IsoDate): Routine | null {
  const id = effectiveRoutineId(appState, iso);

  return id ? (appState.routines.find((routine) => routine.id === id) ?? null) : null;
}

export interface PlannedSession extends DaySession {
  key: string;
  routine: Routine;
  completed: boolean;
}

/** Match each saved workout to one planned occurrence, including repeated routines. */
export function sessionProgress(appState: ScheduleProgress, iso: IsoDate): PlannedSession[] {
  const remaining = new Map<Id, number>();

  for (const workout of appState.workouts) {
    if (workout.d === iso && workout.routineId) {
      remaining.set(workout.routineId, (remaining.get(workout.routineId) ?? 0) + 1);
    }
  }

  const occurrences = new Map<Id, number>();
  const routines = new Map(appState.routines.map((routine) => [routine.id, routine]));

  return effectiveSessions(appState, iso).flatMap((session) => {
    const routine = routines.get(session.routineId);

    if (!routine) {
      return [];
    }

    const occurrence = (occurrences.get(session.routineId) ?? 0) + 1;
    occurrences.set(session.routineId, occurrence);
    const count = remaining.get(session.routineId) ?? 0;

    if (count > 0) {
      remaining.set(session.routineId, count - 1);
    }

    return [
      Object.assign({}, session, {
        routine,
        completed: count > 0,
        key: `${session.routineId}:${occurrence}`,
      }),
    ];
  });
}

export function nextPlannedRoutine(appState: ScheduleProgress, iso: IsoDate): Routine | null {
  const next = sessionProgress(appState, iso).find((session) => !session.completed);

  return next?.routine ?? null;
}
