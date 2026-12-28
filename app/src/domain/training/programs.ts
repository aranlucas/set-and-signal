import type {
  AppState,
  ExConfig,
  LoggedSet,
  RepsSet,
  Routine,
  ActiveEntry,
} from "@/shared/lib/types";
import { z } from "zod";
import { exOr } from "../exercises/exercises";
import { availableAlternatives, SESSION_MOVEMENTS } from "./session-planner";
import { best1RM } from "./onerm";
import { platesFor } from "./plates";
import { applyPrescription, nextPrescription } from "./progression";
import { buildSets, defaultConfig, modeOf } from "./history";

export function currentGym(state: AppState) {
  return state.gyms?.find((g) => g.id === state.gymId);
}

export function substitute(config: ExConfig, id: string): ExConfig {
  const next = {
    id,
    ...defaultConfig(id),
    sets: config.sets,
    sg: config.sg,
    backups: [config.id, ...(config.backups ?? []).filter((b) => b !== id)],
  };

  return modeOf(next) === "reps" && modeOf(config) === "reps"
    ? { ...next, reps: config.reps }
    : next;
}

export function gymExercise(state: AppState, cfg: ExConfig) {
  const gym = currentGym(state);

  if (
    !gym?.equipment.length ||
    !cfg.backups?.length ||
    !SESSION_MOVEMENTS.some((m) => m.id === cfg.id)
  ) {
    return cfg;
  }

  const options = availableAlternatives(cfg, gym.equipment);

  if (options.some((o) => o.id === cfg.id)) {
    return cfg;
  }

  const backup = cfg.backups.find((id) => options.some((o) => o.id === id));

  return backup ? substitute(cfg, backup) : cfg;
}

function available(state: AppState, id: string, weight: number, advanceFrom?: number) {
  const gym = currentGym(state);

  if (!gym || !weight) {
    return weight;
  }

  const eq = exOr(id).eq?.toLowerCase();
  const stack = gym.stacks[id] ?? (eq === "dumbbell" ? gym.dumbbells : []);

  if (stack.length) {
    const choices = stack.toSorted((a, b) => a - b);

    if (advanceFrom !== undefined && weight > advanceFrom) {
      return choices.find((n) => n >= weight) ?? choices.at(-1) ?? weight;
    }

    return choices.findLast((n) => n <= weight) ?? choices[0];
  }

  if (eq === "barbell") {
    return platesFor(weight, gym.plates)?.achieved ?? gym.plates.bar;
  }

  return weight;
}

const weeks = [
  [
    [65, 5],
    [75, 5],
    [85, 5],
  ],
  [
    [70, 3],
    [80, 3],
    [90, 3],
  ],
  [
    [75, 5],
    [85, 3],
    [95, 1],
  ],
  [
    [40, 5],
    [50, 5],
    [60, 5],
  ],
];

export function prescribe(
  state: AppState,
  config: ExConfig,
  routine?: Routine | null,
): ActiveEntry {
  const gym = currentGym(state);
  const view = gym ? { ...state, plates: gym.plates } : state;

  const fixed =
    !!routine &&
    (config.weight !== undefined ||
      modeOf(config) !== "reps" ||
      !!config.bodyweight ||
      !!routine.sessionPlan ||
      (config.prog ?? routine.prog) === "off");

  const plan = fixed || config.program ? null : nextPrescription(view, config, routine);

  let sets: LoggedSet[] = applyPrescription(
    buildSets(fixed ? { workouts: [] } : view, config),
    plan,
  );

  const why = plan?.why;

  let explanation = why?.defaultValue.replaceAll(/{{(\w+)}}/g, (_, key: string) =>
    String(z.union([z.number(), z.string()]).safeParse(why.values?.[key]).data ?? ""),
  );

  const target = { ...config };
  const step = config.inc || (state.unit === "kg" ? 2.5 : 5);

  const history = state.workouts
    .flatMap((w) =>
      w.entries.filter(
        (e) =>
          e.id === config.id && e.target?.program === config.program && e.sets.some((s) => s.done),
      ),
    )
    .map((e) => e.sets.filter((s): s is RepsSet => "r" in s && !s.wu));

  const last = history.at(-1);

  let advanceFrom =
    plan?.kind === "up" || (fixed && !config.program && (config.prog ?? routine?.prog) !== "off")
      ? last?.[0]?.w
      : undefined;

  if (config.program === "531" || config.program === "block") {
    const base =
      config.trainingMax ||
      state.workouts
        .flatMap((w) => w.entries)
        .find(
          (e) =>
            e.id === config.id && e.target?.program === config.program && e.target?.trainingMax,
        )?.target?.trainingMax ||
      0.9 * (best1RM(state, config.id)?.est ?? 0) ||
      config.weight ||
      0;

    if (!base) {
      throw new Error("Set a training max for " + exOr(config.id).n);
    }

    target.trainingMax = base;
    const cycle = Math.floor(history.length / 4);
    const week = history.length % 4;
    const tm = base + cycle * step;

    const rows =
      config.program === "531"
        ? weeks[week]
        : Array.from(
            { length: config.sets },
            () =>
              [
                [65, 10],
                [70, 8],
                [80, 5],
                [85, 3],
              ][week],
          );

    sets = rows.map(([percent, r], i) => ({
      w: Math.round(((tm * percent) / 100) * 100) / 100,
      r,
      done: false,
      amrap: config.program === "531" && week !== 3 && i === rows.length - 1,
    }));
    explanation =
      (config.program === "531" ? "5/3/1" : week < 2 ? "Accumulation" : "Intensification") +
      " · Week " +
      (week + 1) +
      " · Training max " +
      Number(tm.toFixed(2)) +
      " " +
      state.unit +
      " · " +
      [...new Set(rows.map((row) => row[0] + "%"))].join(" / ");
  } else if (config.program === "triple") {
    const low = config.repsMin || config.reps || 5;
    const high = config.repsMax || Math.max(low, 10);

    let n = last?.length || config.sets;
    let w = last?.[0]?.w ?? config.weight ?? 0;
    let r = last ? Math.max(low, Math.min(...last.map((s) => s.r))) : low;

    explanation = "Build reps, then sets, then load.";

    if (last?.length && last.every((s) => s.done && s.r >= low)) {
      if (r < high) {
        r = Math.min(high, r + (config.side ? 2 : 1));
      } else if (n < (config.maxSets || Math.min(config.sets + 2, 12))) {
        n++;
        r = low;
      } else {
        advanceFrom = w;
        w += step;
        n = config.sets;
        r = low;
      }
    }

    sets = Array.from({ length: n }, () => ({ w, r, done: false }));
  }

  const top = sets[0];
  sets = sets.map((s, i) => {
    if (!("w" in s)) {
      return s;
    }

    const backoff =
      i > 0 && config.backoff && top && "w" in top ? (top.w * config.backoff) / 100 : undefined;

    const w = available(
      state,
      config.id,
      Number((backoff ?? s.w).toFixed(2)),
      backoff ? undefined : advanceFrom,
    );

    if (!("r" in s)) {
      return { ...s, w };
    }

    const r = backoff ? config.backoffReps || s.r : s.r;
    const next: RepsSet = { ...s, w, r };

    if (config.side) {
      next.left = Math.ceil(r / 2);
    }

    if (config.failure === "all" || (config.failure === "last" && i === sets.length - 1)) {
      next.amrap = true;
    }

    return next;
  });

  return {
    id: config.id,
    sg: config.sg,
    target,
    plan,
    sets,
    initialSets: sets.length,
    explanation,
  };
}
