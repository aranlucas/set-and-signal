import type { AppState, ExConfig } from "@/shared/lib/types";
import { exOr } from "../exercises/exercises";
import { policyFor } from "./progression";
import { cleanupSg } from "./history";
import { validSessionConfig } from "./session-planner";

interface Edit {
  key: string;
  label: string;
  slot?: number;
  config?: ExConfig;
}

export function changes(state: AppState) {
  const active = state.active;
  const original = active?.original;

  if (!active || !original || original.prog === "fivefold") {
    return [];
  }

  const current = state.routines.find((r) => r.id === original.id);

  if (JSON.stringify(current) !== JSON.stringify(original)) {
    return [];
  }

  const edits: Edit[] = [];

  for (const [slot, cfg] of original.ex.entries()) {
    if (!active.entries.some((e) => e.slot === slot)) {
      edits.push({ key: "remove" + slot, label: "Remove " + exOr(cfg.id).n, slot });
    }
  }

  for (const [i, entry] of active.entries.entries()) {
    const { slot, target, sets } = entry;
    const prev = slot === undefined ? undefined : original.ex[slot];
    const done = sets.filter((s) => s.done && !("wu" in s && s.wu));

    if (!done.length) {
      continue;
    }

    const cfg = { ...target };

    if (prev?.id === cfg.id && cfg.program && !prev.trainingMax) {
      delete cfg.trainingMax;
    }

    if (!target.program) {
      cfg.sets += sets.length - (entry.initialSets ?? sets.length);
    }

    const first = done[0];

    if (
      (entry.edited || !prev) &&
      !target.program &&
      policyFor(target, original) === "off" &&
      "r" in first
    ) {
      if (done.every((s) => "r" in s && s.r === first.r)) {
        cfg.reps = first.r;
      }

      if (!target.backoff && done.every((s) => "w" in s && s.w === first.w)) {
        cfg.weight = first.w;
      }
    }

    if (!validSessionConfig(cfg) || JSON.stringify(cfg) === JSON.stringify(prev)) {
      continue;
    }

    const name = exOr(cfg.id).n;

    const action = !prev
      ? "Add " + name
      : prev.id !== cfg.id
        ? "Swap " + exOr(prev.id).n + " for " + name
        : "Update " + name;

    edits.push({
      key: "edit" + i,
      slot,
      config: cfg,
      label:
        action +
        " · " +
        cfg.sets +
        " × " +
        (cfg.reps ?? cfg.sec ?? cfg.min ?? "") +
        (cfg.weight ? " at " + cfg.weight + " " + state.unit : ""),
    });
  }

  return edits;
}

export function keepChanges(state: AppState, keys: string[]) {
  if (!keys.length) {
    return;
  }

  const selected = changes(state).filter((edit) => keys.includes(edit.key));
  const routine = state.routines.find((r) => r.id === state.active?.routineId);

  if (!routine || selected.length !== keys.length) {
    throw new Error("Routine changed. Review your choices again.");
  }

  const ex = routine.ex.flatMap((cfg, i) => {
    const edit = selected.find((e) => e.slot === i);

    return edit ? (edit.config ? [edit.config] : []) : [cfg];
  });

  for (const edit of selected) {
    if (edit.slot === undefined && edit.config) {
      ex.push(edit.config);
    }
  }

  if (!ex.length) {
    throw new Error("Keep at least one exercise.");
  }

  cleanupSg(ex);
  routine.ex = ex;
}
