import { exerciseMuscleSnapshot } from "@/domain/exercises/muscles";
import { DEFAULT_APP_STATE } from "@/domain/training/default-state";
import { registerCustom, exOr } from "@/domain/exercises/exercises";
import { appState, parsePayload, parseStoredState } from "@/shared/lib/schemas";
import { todayISO, uid } from "@/shared/lib/format";
import {
  applyPrescription,
  applyWorkoutProgression,
  nextPrescription,
} from "@/domain/training/progression";
import {
  buildSets,
  workoutVolume,
  bestWeightFor,
  isWarmup,
  modeOf,
  supersetUnits,
  unitOf,
} from "@/domain/training/history";
import type {
  ActiveWorkout,
  LoggedSet,
  AppState,
  Routine,
  Workout,
  ExConfig,
} from "@/shared/lib/types";
import { hostedDocumentSchema } from "../domain/hosted";
import {
  saveLocalPlannerData,
  savePlannerEdit,
  readHostedDraft,
  localPlannerData,
} from "../data/cloud";
import { getSnapshot } from "../data/store";
import { writeGuest } from "./platform";

const sources = new WeakMap<AppState, string | null>();

export function decode(raw: string | null): AppState {
  const patch = parseStoredState(raw);

  if (raw && !patch) {
    throw new Error("Could not open this training profile. The original data has been kept.");
  }

  return Object.assign({}, DEFAULT_APP_STATE, patch, {
    workouts: (patch?.workouts ?? []).map((w) => ({
      ...w,
      routineId: w.routineId ?? null,
      prs: w.prs ?? [],
    })),
  });
}

export function readProfile(owner: string, source: string) {
  const raw = localPlannerData(owner);
  const local = decode(raw);

  if (!owner && !raw) {
    local.unit = getSnapshot().state.settings.unit;
  }

  const state = owner ? { ...decode(source), active: local.active } : local;
  sources.set(state, owner ? source : raw);
  registerCustom(state.customEx);

  return state;
}

export function saveProfile(owner: string, previous: AppState, next: AppState) {
  const raw = JSON.stringify(next);
  decode(raw);

  if (owner) {
    savePlannerEdit(
      owner,
      hostedDocumentSchema.parse(JSON.parse(JSON.stringify(previous))),
      hostedDocumentSchema.parse(JSON.parse(raw)),
      JSON.stringify({ active: next.active }),
      sources.get(previous),
    );
  } else if (!writeGuest(raw, sources.get(previous))) {
    saveLocalPlannerData(owner, raw);
  }

  sources.set(next, raw);
  registerCustom(next.customEx);
}

export function recordRoutineSet(
  active: ActiveWorkout,
  index: number,
  row: number,
  set: LoggedSet,
  restSec: number,
  now = Date.now(),
): ActiveWorkout {
  const entry = active.entries[index];
  const entries = active.entries.with(index, { ...entry, sets: entry.sets.with(row, set) });
  let restUntil = active.restUntil;

  if (entry.sets[row].done !== set.done) {
    const pending = entries.some((e) => e.sets.some((s) => !s.done));

    // Only wait for participating exercises in this round. A shorter
    // partner has no set at this index, and does not delay the rest.
    const pairedSetPending =
      entry.sg &&
      unitOf(supersetUnits(entries), index).some((i) => entries[i].sets[row]?.done === false);

    restUntil = set.done && pending && !pairedSetPending && restSec ? now + restSec * 1000 : 0;
  }

  return { ...active, entries, restUntil };
}

export function saveActiveWorkout(owner: string, previous: AppState, active: ActiveWorkout) {
  if (previous.active?.id !== active.id) {
    throw new Error("This workout changed. Reopen it before saving.");
  }

  parsePayload(appState.entries.active, active);
  const next = { ...previous, active };
  const source = sources.get(previous);
  const raw = JSON.stringify(owner ? { active } : next);

  if (owner || !writeGuest(raw, source)) {
    saveLocalPlannerData(owner, raw);
  }

  sources.set(next, owner ? (source ?? null) : raw);

  return next;
}

export function nameOf(id: string) {
  return exOr(id).n;
}

export function startEntry(state: AppState, config: ExConfig, routine: Routine | null) {
  // Finishing a session already advances the saved targets. A heavier session in
  // another routine must not override the weight or rep count the user chose.
  const prescribed =
    !!routine &&
    (config.weight !== undefined ||
      modeOf(config) !== "reps" ||
      !!config.bodyweight ||
      !!routine.sessionPlan ||
      (config.prog ?? routine.prog) === "off");

  const plan = prescribed ? null : nextPrescription(state, config, routine);

  return {
    id: config.id,
    sg: config.sg,
    target: { ...config },
    plan,
    sets: applyPrescription(buildSets(prescribed ? { workouts: [] } : state, config), plan),
  };
}

export function startRoutine(state: AppState, routine: Routine | null) {
  if (state.active || getSnapshot().state.active || readHostedDraft()) {
    throw new Error("Finish or discard your active workout first.");
  }

  state.active = {
    id: uid(),
    name: routine?.name ?? "Freestyle",
    routineId: routine?.id ?? null,
    start: Date.now(),
    d: todayISO(),
    cur: 0,
    bw: state.bodyweight.at(-1)?.w ?? null,
    sessionPlan: routine?.sessionPlan,
    entries: routine?.ex.map((cfg) => startEntry(state, cfg, routine)) ?? [],
  };
}

export function finishRoutine(state: AppState, note: string) {
  const active = state.active;

  if (!active) {
    throw new Error("No active workout");
  }

  const workout: Workout = {
    id: active.id,
    d: active.d,
    start: active.start,
    end: Date.now(),
    routineId: active.routineId,
    name: active.name,
    bw: active.bw,
    note,
    sessionPlan: active.sessionPlan,
    prs: [],
    vol: 0,
    entries: [],
  };

  for (const entry of active.entries) {
    if (!entry.sets.some((set) => set.done)) {
      continue;
    }

    const best = Math.max(
      0,
      ...entry.sets.map((set) => (set.done && !isWarmup(set) && "w" in set ? set.w : 0)),
    );

    if (best > bestWeightFor(state, entry.id)) {
      workout.prs.push(entry.id);
    }

    if (best > (state.exWeights[entry.id]?.w ?? 0)) {
      state.exWeights[entry.id] = { w: best, d: active.d };
    }

    workout.entries.push({
      id: entry.id,
      target: entry.target,
      sets: entry.sets,
      topW: entry.topW ?? null,
      muscleSnapshot: exerciseMuscleSnapshot(exOr(entry.id)),
    });
  }

  if (!workout.entries.length) {
    throw new Error("Log at least one set first.");
  }

  workout.vol = workoutVolume(workout);
  state.workouts.push(workout);
  applyWorkoutProgression(state, workout);
  state.active = null;
}
