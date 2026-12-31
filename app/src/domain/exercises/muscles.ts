import * as validation from "valibot";
// Which muscles an exercise trains, and how hard — the data behind every muscle map.
//
// The exercise dataset names muscles in free text and is not consistent about it:
// "shoulders", "deltoids" and "delts" are the same thing, so are "quads" and
// "quadriceps", "lats" and "latissimus dorsi", "core" and "abdominals". Nineteen
// primary and forty secondary spellings collapse onto the eighteen muscles the body
// map can actually draw, via ALIAS below. Anything genuinely undrawable (hands,
// ankles, "cardiovascular system") maps to null and is dropped rather than guessed at.
import type { MuscleSnapshot } from "@/shared/lib/types";

type MusclesOfProps = {
  tg?: string;
  sm?: readonly string[];
  bp?: string;
  muscleWeights?: Partial<Record<string, number>>;
};

type ExerciseMuscleSnapshotProps = { n?: string; bp?: string; tg?: string; sm?: readonly string[] };

// The muscles a map can shade, in head-to-toe order — also the order of any list
// built from them, so "what am I neglecting" reads top-down like a body.
export const MUSCLES = [
  "trapezius",
  "deltoids",
  "chest",
  "upper-back",
  "serratus",
  "biceps",
  "triceps",
  "forearm",
  "abs",
  "obliques",
  "lower-back",
  "gluteal",
  "quadriceps",
  "hamstring",
  "adductors",
  "hip-flexors",
  "calves",
  "tibialis",
] as const;

export type MuscleSlug = (typeof MUSCLES)[number];

// Every spelling that occurs in the dataset's `tg` and `sm` fields. null = not drawable.
const ALIAS = new Map<string, MuscleSlug | null>(
  Object.entries({
    // primaries
    abs: "abs",
    pectorals: "chest",
    biceps: "biceps",
    glutes: "gluteal",
    delts: "deltoids",
    triceps: "triceps",
    "upper back": "upper-back",
    lats: "upper-back",
    calves: "calves",
    quads: "quadriceps",
    forearms: "forearm",
    hamstrings: "hamstring",
    spine: "lower-back",
    traps: "trapezius",
    adductors: "adductors",
    "serratus anterior": "serratus",
    abductors: "gluteal",
    "levator scapulae": "trapezius",
    "cardiovascular system": null,
    // secondaries
    shoulders: "deltoids",
    deltoids: "deltoids",
    "rear deltoids": "deltoids",
    "rotator cuff": "deltoids",
    quadriceps: "quadriceps",
    core: "abs",
    abdominals: "abs",
    "lower abs": "abs",
    chest: "chest",
    "upper chest": "chest",
    "hip flexors": "hip-flexors",
    obliques: "obliques",
    "lower back": "lower-back",
    rhomboids: "upper-back",
    trapezius: "trapezius",
    back: "upper-back",
    "latissimus dorsi": "upper-back",
    brachialis: "biceps",
    soleus: "calves",
    shins: "tibialis",
    wrists: "forearm",
    "wrist flexors": "forearm",
    "wrist extensors": "forearm",
    "grip muscles": "forearm",
    groin: "adductors",
    "inner thighs": "adductors",
    ankles: null,
    feet: null,
    hands: null,
    "ankle stabilizers": null,
    sternocleidomastoid: null,
  } satisfies Record<string, MuscleSlug | null>),
);

// Custom exercises carry only a body part, so they fall back to it. Weights inside a
// group sum to 1 — "upper legs" spreads over three muscles rather than counting triple.
const BY_BODYPART = new Map<string, Partial<Record<MuscleSlug, number>>>(
  Object.entries({
    chest: { chest: 1 },
    back: { "upper-back": 0.75, "lower-back": 0.25 },
    shoulders: { deltoids: 1 },
    "upper arms": { biceps: 0.5, triceps: 0.5 },
    "lower arms": { forearm: 1 },
    waist: { abs: 0.7, obliques: 0.3 },
    "upper legs": { quadriceps: 0.4, hamstring: 0.35, gluteal: 0.25 },
    "lower legs": { calves: 0.8, tibialis: 0.2 },
    neck: { trapezius: 1 },
    cardio: {},
  } satisfies Record<string, Partial<Record<MuscleSlug, number>>>),
);

const SECONDARY = 0.4; // a supporting muscle counts this much against a primary

/** Muscles one exercise trains: { slug: 0…1 }. */
export function musclesOf(
  ex: MusclesOfProps | null | undefined,
): Partial<Record<MuscleSlug, number>> {
  if (!ex) {
    return {};
  }

  if (ex.muscleWeights) {
    const snapshotLoad: Partial<Record<MuscleSlug, number>> = {};

    for (const slug of MUSCLES) {
      const weight = ex.muscleWeights[slug];

      if (weight !== undefined && Number.isFinite(weight) && weight > 0) {
        snapshotLoad[slug] = weight;
      }
    }

    if (Object.keys(snapshotLoad).length > 0) {
      return snapshotLoad;
    }
  }

  const muscleLoad: Partial<Record<MuscleSlug, number>> = {};

  const addMuscle = (name: string | undefined, weight: number): void => {
    const slug = ALIAS.get(
      (validation.is(validation.string(), name) ? name : "").toLowerCase().trim(),
    );

    if (slug) {
      muscleLoad[slug] = Math.max(muscleLoad[slug] || 0, weight);
    }
  };

  addMuscle(ex.tg, 1);

  for (const muscle of ex.sm || []) {
    addMuscle(muscle, SECONDARY);
  }

  // Nothing recognised (custom exercises, or a target we don't draw) — use the body part.
  if (Object.keys(muscleLoad).length === 0) {
    Object.assign(muscleLoad, BY_BODYPART.get(ex.bp || "") || {});
  }

  return muscleLoad;
}

/** Persist the small, canonical part of a custom exercise that history needs after deletion. */
export function exerciseMuscleSnapshot(
  ex: ExerciseMuscleSnapshotProps | null | undefined,
): MuscleSnapshot {
  if (!ex) {
    return {};
  }

  const snapshot: MuscleSnapshot = {};

  if (ex.n) {
    snapshot.n = ex.n;
  }

  if (ex.bp) {
    snapshot.bp = ex.bp;
  }

  const weights = musclesOf(ex);

  if (Object.keys(weights).length > 0) {
    snapshot.muscleWeights = { ...weights };
  }

  return snapshot;
}
