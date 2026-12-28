import { canonical } from "@set-and-signal/training/state";
import { convertLoad, LIFT_IDS } from "@set-and-signal/training/records";
import { cleanupSg, modeOf, supersetUnits } from "@/domain/training/history";
import { validSessionConfig } from "@/domain/training/session-planner";
import { uid } from "@/shared/lib/format";
import type { AppState, ExConfig, Routine, Unit, Weekday } from "@/shared/lib/types";
import { ROUTINE, type AppState as LiftingState, type WorkoutKind } from "../domain/workout";

export const WEEK: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function isLiftingRoutine(item: Routine) {
  return item.prog === "fivefold" && (item.id === "fivefold-A" || item.id === "fivefold-B");
}

export function routineDays(state: Pick<AppState, "week">, id: string) {
  return WEEK.filter((day) => state.week[day]?.some((session) => session.routineId === id));
}

export function supersetLabels(exercises: ReadonlyArray<Pick<ExConfig, "sg">>) {
  const labels = new Map<number, string>();
  const groups = supersetUnits(exercises).filter((group) => group.length > 1);

  for (const [i, group] of groups.entries()) {
    const title = groups.length === 1 ? "Superset" : "Superset " + (i + 1);

    for (const [position, index] of group.entries()) {
      labels.set(index, title + " · " + (position + 1) + " of " + group.length);
    }
  }

  return labels;
}

// Join or split at the selected boundary while keeping the rest of each
// group together. Never mutate the original saved routine during editing.
export function togglePair(ex: ExConfig[], index: number) {
  const current = ex[index];
  const previous = ex[index - 1];

  if (!current || !previous) {
    return ex;
  }

  const copy = ex.map((item) => ({ ...item }));
  const split = current.sg && current.sg === previous.sg;
  const sg = split ? uid() : (previous.sg ?? uid());

  if (!split) {
    copy[index - 1].sg = sg;
  }

  copy[index].sg = sg;

  for (let i = index + 1; current.sg && i < ex.length && ex[i].sg === current.sg; i++) {
    copy[i].sg = sg;
  }

  cleanupSg(copy);

  return copy;
}

// Copies are independent of the synced 5×5 routines and their progression state.
export function liftingRoutine(
  lifting: Pick<LiftingState, "plans" | "settings">,
  kind: WorkoutKind,
  unit: Unit,
): Routine {
  const convert = (value: number) =>
    Math.round(convertLoad(value, lifting.settings.unit, unit) * 100) / 100;

  return {
    id: "fivefold-" + kind,
    name: "5×5 Workout " + kind,
    emoji: "barbell",
    prog: "linear",
    ex: ROUTINE[kind].map((lift) => ({
      id: LIFT_IDS[lift],
      sets: lift === "deadlift" ? 1 : 5,
      reps: 5,
      weight: convert(lifting.plans[lift].weight),
      inc: convert(lifting.plans[lift].increment),
    })),
  };
}

export function copyRoutine(source: Routine): Routine {
  return {
    id: uid(),
    name: source.name.slice(0, 53) + " · copy",
    emoji: source.emoji,
    note: source.note,
    prog: source.prog === "fivefold" ? "linear" : source.prog,
    ex: source.ex.map(({ fivefold: _policy, ...entry }) => ({
      ...entry,
      prog: entry.prog === "fivefold" ? "linear" : entry.prog,
    })),
  };
}

export function validTarget(cfg: ExConfig) {
  const mode = modeOf(cfg);
  const amount = mode === "cardio" ? cfg.min : mode === "time" ? cfg.sec : cfg.reps;

  return (
    amount !== undefined &&
    validSessionConfig(cfg) &&
    (cfg.weight === undefined || (cfg.weight >= 0 && cfg.weight <= 10000)) &&
    (cfg.speed === undefined || (cfg.speed >= 0 && cfg.speed <= 80)) &&
    (cfg.inc === undefined || (cfg.inc >= 0 && cfg.inc <= 200)) &&
    (cfg.repsMin === undefined || (Number.isInteger(cfg.repsMin) && cfg.repsMin >= 1)) &&
    (cfg.repsMax === undefined ||
      (Number.isInteger(cfg.repsMax) && cfg.repsMax >= (cfg.repsMin ?? 1)))
  );
}

export function saveRoutine(
  state: AppState,
  draft: Routine,
  days: Weekday[],
  original?: Routine,
  previousDays?: Weekday[],
) {
  if (
    !draft.name.trim() ||
    draft.name.trim().length > 60 ||
    !draft.ex.length ||
    !draft.ex.every(validTarget)
  ) {
    throw new Error("Add a name and valid exercise targets before saving.");
  }

  const at = state.routines.findIndex((r) => r.id === draft.id);

  if (original ? at < 0 || canonical(original) !== canonical(state.routines[at]) : at >= 0) {
    throw new Error("This routine changed. Reopen it before saving.");
  }

  if (previousDays && canonical(routineDays(state, draft.id)) !== canonical(previousDays)) {
    throw new Error("The schedule changed. Reopen this routine before saving.");
  }

  const copy = { ...draft, name: draft.name.trim(), ex: draft.ex.map((cfg) => ({ ...cfg })) };
  cleanupSg(copy.ex);

  if (at < 0) {
    state.routines.push(copy);
  } else {
    state.routines[at] = copy;
  }

  setRepeatDays(state.week, copy.id, days);
}

export function setRepeatDays(week: AppState["week"], id: string, days: Weekday[]) {
  // Keep other routines, ordering, labels, times and repeated slots intact.
  for (const day of WEEK) {
    const slots = week[day] ?? [];
    const present = slots.some((slot) => slot.routineId === id);

    if (days.includes(day) && !present) {
      week[day] = [...slots, { routineId: id }];
    } else if (!days.includes(day) && present) {
      week[day] = slots.filter((slot) => slot.routineId !== id);
    }
  }
}

export function removeRoutine(state: AppState, original: Routine) {
  const current = state.routines.find((r) => r.id === original.id);

  if (!current || canonical(current) !== canonical(original)) {
    throw new Error("This routine changed. Reopen it before deleting.");
  }

  state.routines = state.routines.filter((r) => r.id !== current.id);
  setRepeatDays(state.week, current.id, []);

  for (const [date, day] of Object.entries(state.dayPlan)) {
    if (!day.sessions?.some((s) => s.routineId === current.id)) {
      continue;
    }

    day.sessions = day.sessions.filter((s) => s.routineId !== current.id);

    if (!day.sessions.length) {
      delete state.dayPlan[date];
    }
  }
}
