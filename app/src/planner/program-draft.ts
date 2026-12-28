import * as v from "valibot";
import { EXIDX } from "@/domain/exercises/exercises";
import { cleanupSg, modeOf, sideReps } from "@/domain/training/history";
import { uid } from "@/shared/lib/format";
import { appState, routine as routineSchema, type JsonValue } from "@/shared/lib/schemas";
import type { AppState, ExConfig, Routine, Unit, Weekday } from "@/shared/lib/types";
import { setRepeatDays, validTarget, WEEK } from "./routine-draft";

export interface ProgramDraft {
  summary: string;
  unit: Unit;
  routines: Routine[];
  week: AppState["week"];
}

const program = v.object({
  summary: v.optional(v.pipe(v.string(), v.maxLength(1000)), ""),
  unit: v.optional(appState.entries.unit),
  routines: v.pipe(v.array(routineSchema), v.minLength(1), v.maxLength(21)),
  week: v.optional(appState.entries.week, {}),
});

const preview = v.union([v.object({ sanitized: program }), program]);

function checkExercise(cfg: ExConfig) {
  if (!Object.hasOwn(EXIDX, cfg.id)) {
    throw new Error("Unknown exercise " + cfg.id + ". Ask for exercise IDs from search_exercises.");
  }

  if (!validTarget(cfg) || cfg.fivefold || cfg.prog === "fivefold" || (cfg.weight ?? 0) > 1000) {
    throw new Error("Check the sets, targets and progression for " + EXIDX[cfg.id].n + ".");
  }

  const mode = modeOf(cfg);

  if (
    (mode !== "reps" && cfg.reps !== undefined) ||
    (mode !== "time" && cfg.sec !== undefined) ||
    (mode !== "cardio" && (cfg.min !== undefined || cfg.speed !== undefined)) ||
    (mode === "cardio" && !!cfg.weight)
  ) {
    throw new Error("Conflicting targets for " + EXIDX[cfg.id].n + ".");
  }
}

// A provider draft and MCP preview_program.sanitized use the same routine graph.
// Create fresh IDs even if an assistant supplies an existing 5×5 or custom ID.
export function reviewProgram(input: JsonValue, unit: Unit): ProgramDraft {
  const parsed = v.safeParse(preview, input);

  if (!parsed.success) {
    throw new Error("Paste a program with routines, exercise IDs, set counts and optional week.");
  }

  const data = "sanitized" in parsed.output ? parsed.output.sanitized : parsed.output;

  if (data.unit && data.unit !== unit) {
    throw new Error("This plan uses " + data.unit + ". Request a new plan in " + unit + ".");
  }

  const ids = new Map<string, string>();

  const routines = data.routines.map((source): Routine => {
    if (
      ids.has(source.id) ||
      !source.name.trim() ||
      source.name.length > 60 ||
      !source.ex.length ||
      source.ex.length > 30 ||
      source.prog === "fivefold"
    ) {
      throw new Error("Use a unique ID, a name and 1–30 exercises for each new routine.");
    }

    const id = uid();
    ids.set(source.id, id);

    const ex = source.ex.map((cfg) => {
      checkExercise(cfg);

      return { ...cfg };
    });

    cleanupSg(ex);

    return {
      id,
      name: source.name.trim(),
      emoji: source.emoji || "barbell",
      prog: source.prog ?? "off",
      ex,
    };
  });

  const week: AppState["week"] = {};

  for (const day of WEEK) {
    const slots = data.week[day] ?? [];

    if (slots.length > 21) {
      throw new Error("Too many sessions on one day.");
    }

    if (slots.length) {
      week[day] = slots.map((slot) => {
        const routineId = ids.get(slot.routineId);

        if (
          !routineId ||
          (slot.start && !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.start)) ||
          (slot.label?.length ?? 0) > 80
        ) {
          throw new Error(
            "Each scheduled session needs a routine from this draft and a valid time.",
          );
        }

        return { ...slot, routineId };
      });
    }
  }

  return { summary: data.summary, unit, routines, week };
}

export function editProgram(draft: ProgramDraft, routine: Routine, days: Weekday[]) {
  const week = { ...draft.week };
  setRepeatDays(week, routine.id, days);

  return {
    ...draft,
    week,
    routines: draft.routines.map((r) => (r.id === routine.id ? routine : r)),
  };
}

export function addProgram(state: AppState, draft: ProgramDraft) {
  if (
    state.unit !== draft.unit ||
    draft.routines.some((r) => state.routines.some((existing) => existing.id === r.id))
  ) {
    throw new Error("The plan or units changed. Review the draft again.");
  }

  for (const item of draft.routines) {
    if (!item.ex.length || !item.name.trim() || item.name.length > 60) {
      throw new Error("Check each routine before saving.");
    }

    for (const entry of item.ex) {
      checkExercise(entry);
    }
  }

  state.routines.push(...draft.routines);

  for (const day of WEEK) {
    const slots = draft.week[day];

    if (slots?.length) {
      state.week[day] = [...(state.week[day] ?? []), ...slots];
    }
  }
}

export function targetText(cfg: ExConfig, unit: Unit) {
  const load = cfg.weight ? " · " + (cfg.bodyweight ? "+" : "") + cfg.weight + " " + unit : "";
  const mode = modeOf(cfg);

  if (mode === "cardio") {
    return (
      cfg.sets + " × " + (cfg.min ?? 20) + " min" + (cfg.speed ? " · " + cfg.speed + " km/h" : "")
    );
  }

  const amount = mode === "time" ? (cfg.sec ?? 45) + " sec" : (cfg.reps ?? 10) + " reps";

  const split = cfg.side && mode === "reps" ? " · " + sideReps(cfg.reps) + "/side" : "";

  return cfg.sets + " × " + amount + load + split;
}
