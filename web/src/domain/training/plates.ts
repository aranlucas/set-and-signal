// Load as close as possible without exceeding the requested weight. Each
// enabled size may be used repeatedly, with the heaviest plate preferred on ties.
import type { AppState, PlateSetup, Unit } from "@/shared/lib/types";

type DEFAULTPLATESValue = { bar: number; avail: number[] };

export const MAX_TOOL_WEIGHT = 10_000;

export const DEFAULT_PLATES: Record<Unit, DEFAULTPLATESValue> = {
  kg: { bar: 20, avail: [25, 20, 15, 10, 5, 2.5, 1.25] },
  lb: { bar: 45, avail: [45, 35, 25, 10, 5, 2.5] },
};

export const COMMON_PLATES: Record<Unit, number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [100, 45, 35, 25, 10, 5, 2.5],
};

export function defaultPlateSetup(unit: Unit): PlateSetup {
  return { on: true, ...DEFAULT_PLATES[unit], avail: [...DEFAULT_PLATES[unit].avail] };
}

// A profile that has never touched the calculator gets the unit defaults. Once a profile
// explicitly turns it off, its saved setup wins and stays off.
export function effectivePlateSetup(unit: Unit, setup: PlateSetup | null | undefined): PlateSetup {
  return setup ?? defaultPlateSetup(unit);
}

export function editablePlateSetup(state: Pick<AppState, "plates" | "unit">) {
  state.plates ??= defaultPlateSetup(state.unit);

  return state.plates;
}

export function togglePlate(state: Pick<AppState, "plates" | "unit">, plate: number) {
  const setup = editablePlateSetup(state);
  setup.avail = setup.avail.includes(plate)
    ? setup.avail.filter((candidate) => candidate !== plate)
    : [...setup.avail, plate];
}

export function barWeightFor(unit: Unit, setup: PlateSetup | null | undefined): number {
  return effectivePlateSetup(unit, setup).bar;
}

export interface PlateBreakdown {
  perSide: Array<{ w: number; count: number }>; // heaviest first
  achieved: number; // total weight the arrangement actually loads
  exact: boolean; // achieved === requested (within rounding)
}

/**
 * Work out the plates for `weight` (total, both sides included). Returns null when there
 * is nothing to compute — target at or below the bare bar, or no plates configured.
 */
export function platesFor(
  weight: number,
  setup: PlateSetup | null | undefined,
): PlateBreakdown | null {
  if (!setup?.on) {
    return null;
  }

  const perSideTarget = (weight - setup.bar) / 2;

  if (!(perSideTarget > 0 && perSideTarget <= MAX_TOOL_WEIGHT / 2)) {
    return null;
  }

  const sizes = [...new Set(setup.avail.map((plate) => Math.round(plate * 100)))]
    .filter((plate) => Number.isFinite(plate) && plate > 0)
    .toSorted((a, b) => b - a);

  if (!sizes.length) {
    return null;
  }

  // In hundredths of a unit, remember the heaviest possible first plate
  // for every reachable load. Greedy selection alone misses e.g. 20+20 with 25s enabled.
  const target = Math.floor(perSideTarget * 100 + 1e-8);
  const first = new Uint32Array(target + 1);
  let best = 0;

  for (let total = 1; total <= target; total++) {
    for (const size of sizes) {
      if (total === size || (total > size && first[total - size])) {
        first[total] = size;
        best = total;
        break;
      }
    }
  }

  const perSide: PlateBreakdown["perSide"] = [];
  let remaining = best;

  while (remaining > 0) {
    const size = first[remaining];

    if (!size) {
      break;
    }

    const last = perSide.at(-1);

    if (last?.w === size / 100) {
      last.count++;
    } else {
      perSide.push({ w: size / 100, count: 1 });
    }

    remaining -= size;
  }

  const achieved = Math.round(setup.bar * 100 + best * 2) / 100;

  return { perSide, achieved, exact: Math.abs(achieved - weight) < 0.01 };
}
