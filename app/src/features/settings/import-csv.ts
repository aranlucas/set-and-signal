import * as validation from "valibot";
// Import a training history exported from another app.
//
// Every one of these apps exports the same thing in a different dialect: one row per
// *set*, carrying a date, an exercise name and some mix of weight/reps/distance/time.
// So this reads a column MAP built from the header rather than fixed positions, which
// means a new app is usually a few header aliases rather than another importer.
//
// Verified against real exports:
//   FitNotes (Android) Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment
//   FitNotes 2 (iOS)   Date,Exercise,Category,Weight (kg),Weight (lbs),Reps,Distance,Distance Unit,Time,Notes,Kind
//   Strong             Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
//   Hevy               title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
// Anything else falls through to loose header matching, which covers Lyfta and the
// spreadsheet round-trips people actually have on disk, as long as the file has a
// date, an exercise name and something measured.
//
// Apple Health is a different animal — an XML dump, often hundreds of MB — and only its
// body-weight records are interesting here. parseBodyweight() scans for those without
// building a DOM.

import { EXDB, EXIDX } from "@/domain/exercises/exercises.js";
import { convertLoad } from "@set-and-signal/training/records";
import { uid } from "@/shared/lib/format.js";
import { sessionLoad, workoutVolume, type SetFields } from "@/domain/training/history.js";
import type {
  AppState,
  BodyweightEntry,
  CustomEx,
  Id,
  IsoDate,
  LoggedSet,
  RepsSet,
  TimeSet,
  Unit,
  Workout,
  WorkoutEntry,
} from "@/shared/lib/types.js";

type ColumnDefinition = readonly [string, string[]];

type SynonymRule = readonly [RegExp, string];

type INDEXValue = { exact: Map<string, Id>; all: IndexEntry[] };

type Session = {
  d: IsoDate;
  ex: Map<Id, RowSet[]>;
  name: string;
  start: number | null;
  end: number | null;
};

type OutValue = { w: number; t: number | null; u: "" | Unit };

type ParseImportProps = { unit?: Unit };

/* ----------------------------------------------------------------- results ---- */

/** A parsed timestamp: iso date plus optional time-of-day in epoch-ms offsets. */
export interface When {
  d: IsoDate;
  t: number | null;
}

export type WorkoutsImport =
  | { error: "empty" | "unrecognised" }
  | {
      kind: "workouts";
      source: string | null;
      workouts: Workout[];
      dateOnlyIds: Set<Id>;
      customEx: CustomEx[];
      // distinct library exercises behind the matched rows — the summary calls this
      // "exercises matched", and counting rows there made three exercises read as five
      matched: number;
      created: number;
      unmatchedNames: string[];
      sets: number;
      skipped: number;
      fileUnit: "" | Unit;
      mixedUnits: boolean;
      converted: boolean;
      rpeSets: number;
      rirSets: number;
      from: IsoDate | null;
      to: IsoDate | null;
    };

export type WeightsImport =
  | { error: "empty" | "unrecognised" }
  | {
      kind: "bodyweight";
      source: string;
      bodyweight: BodyweightEntry[];
      mixedUnits: boolean;
      fileUnit: "" | Unit;
      converted: boolean;
      from: IsoDate;
      to: IsoDate;
    };

export type ParseResult = WorkoutsImport | WeightsImport;

/* ----------------------------------------------------------------- CSV ---- */

/**
 * A real CSV reader: quoted fields, embedded commas and newlines, doubled quotes, BOM
 * and CRLF. Splitting on commas breaks on the first exercise named "Bench Press, Close
 * Grip" — and a whole history would import shifted by one column without ever erroring.
 */
// eslint-disable-next-line anti-slop/no-unknown-parameters -- CSV import preserves its public arbitrary-input contract, normalizes through String, then parses quotes/escapes into string cells.
export function parseCSV(text: unknown): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = String(text).replace(/^\uFEFF/, "");

  for (let i = 0; i < s.length; i++) {
    const c = s[i];

    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") {
        i++;
      }

      row.push(field);
      field = "";

      if (row.some((x) => x !== "")) {
        rows.push(row);
      }

      row = [];
    } else {
      field += c;
    }
  }

  row.push(field);

  if (row.some((x) => x !== "")) {
    rows.push(row);
  }

  return rows;
}

const norm = (h: string) =>
  h
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim();

// header text -> the field we care about. Specific names first; first match wins.
const COLUMNS: ReadonlyArray<ColumnDefinition> = [
  ["exercise", ["exercise", "exercise name", "exercise title"]],
  ["date", ["date", "workout date"]],
  ["startTime", ["start time"]],
  ["endTime", ["end time"]],
  ["workoutName", ["workout name", "title"]],
  ["category", ["category", "body part", "muscle group"]],
  ["weightKg", ["weight kg"]],
  ["weightLb", ["weight lbs", "weight lb"]],
  ["weight", ["weight"]],
  ["weightUnit", ["weight unit", "unit"]],
  ["reps", ["reps", "repetitions"]],
  ["mode", ["mode", "exercise mode", "set mode"]],
  // Hevy and Strong both write an RPE per set. Nothing mainstream exports RIR, but read it
  // when it is there rather than dropping the column on the floor.
  ["rpe", ["rpe", "rpe rating"]],
  ["rir", ["rir", "reps in reserve"]],
  ["distanceKm", ["distance km"]],
  ["distance", ["distance"]],
  ["distanceUnit", ["distance unit"]],
  ["seconds", ["seconds", "duration seconds"]],
  ["time", ["time", "duration"]],
  ["setType", ["set type"]],
  ["note", ["comment", "comments", "notes", "note"]],
];

function mapHeader(header: string[]) {
  const map: Record<string, number | undefined> = {};

  for (const [i, h] of header.entries()) {
    const n = norm(h);

    for (const [field, names] of COLUMNS) {
      if (map[field] === undefined && names.includes(n)) {
        map[field] = i;
      }
    }
  }

  return map;
}

/** Name of the app a header looks like — shown back to the user so they can sanity-check. */
export function detectSource(header: string[]): string | null {
  const h = new Set(header.map(norm));

  if (h.has("exercise title") && h.has("set index")) {
    return "Hevy";
  }

  if (h.has("exercise name") && h.has("set order")) {
    return "Strong";
  }

  if (h.has("exercise") && h.has("kind")) {
    return "FitNotes (iOS)";
  }

  if (h.has("exercise") && h.has("weight unit")) {
    return "FitNotes";
  }

  if (h.has("exercise") && h.has("category")) {
    return "FitNotes";
  }

  return null;
}

/* ------------------------------------------------------ exercise matching -- */

// Other apps bolt qualifiers onto names — Hevy writes "Leg Press (Machine)", Strong
// "Snatch (Barbell)", FitNotes "Lat Pulldown (Pulley)" — while the dataset writes
// "barbell snatch". Strip the parentheses, expand the shorthand, then compare as a
// sorted bag of words so word order stops mattering.
const SYN: ReadonlyArray<SynonymRule> = [
  [/\bbb\b/g, "barbell"],
  [/\bdb\b/g, "dumbbell"],
  [/\bkb\b/g, "kettlebell"],
  [/\bohp\b/g, "overhead press"],
  [/\bbw\b/g, "body weight"],
  [/\bbodyweight\b/g, "body weight"],
  [/\bsmith machine\b/g, "smith"],
  [/\bmachine\b/g, "lever"],
  [/\bez bar\b/g, "ez barbell"],
  [/\bpull ups?\b/g, "pull up"],
  [/\bchin ups?\b/g, "chin up"],
  [/\bpush ups?\b/g, "push up"],
  [/\bsit ups?\b/g, "sit up"],
  [/\bdips?\b/g, "dip"],
  [/\braises?\b/g, "raise"],
  [/\bcurls?\b/g, "curl"],
  [/\bpresses\b/g, "press"],
  [/\bextensions?\b/g, "extension"],
  [/\bcables?\b/g, "cable"],
];

// Words that say nothing about which exercise this is, so they shouldn't stop a match.
const FILLER = new Set([
  "the",
  "a",
  "with",
  "and",
  "v",
  "variation",
  "version",
  "pulley",
  "weighted",
]);

function wordsOf(name: string | null | undefined): string[] {
  // Parentheses are unwrapped rather than dropped: "Bench Press (Barbell)" carries its
  // equipment in there, and the dataset writes that as "barbell bench press".
  let k = (name || "")
    .toLowerCase()
    .replaceAll(/[()[\]]/g, " ")
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim();

  for (const [re, to] of SYN) {
    k = k.replace(re, to);
  }

  return k.split(" ").filter((w) => w && !FILLER.has(w));
}

const keyOf = (name: string | null | undefined) => wordsOf(name).toSorted().join(" ");

interface IndexEntry {
  id: Id;
  set: Set<string>;
  n: number;
}

let INDEX: INDEXValue | null = null;

function buildIndex() {
  if (INDEX) {
    return INDEX;
  }

  const all: IndexEntry[] = [];
  const index = { exact: new Map<string, Id>(), all };

  for (const e of EXDB) {
    const w = wordsOf(e.n);
    const k = w.slice().toSorted().join(" ");

    if (!index.exact.has(k)) {
      index.exact.set(k, e.id);
    }

    index.all.push({ id: e.id, set: new Set(w), n: w.length });
  }

  INDEX = index;

  return index;
}

// Curated: the names people actually log, mapped by hand to the dataset id they mean.
//
// Other apps let you name a lift "Bench Press"; the dataset only has qualified names
// like "barbell bench press". Word-overlap alone can't resolve that — "bench press" sits
// inside thirty-three entries — and where it *is* unique it tends to be wrong, happily
// resolving "Squat" to "weighted squat" and "Leg Press" to "smith leg press". So the
// common vocabulary is spelled out. The convention is that an unqualified name means the
// canonical barbell version, which is what these apps assume when they show it to you.
// Extending this table is the intended way to improve import accuracy.
const ALIAS_EX = new Map<string, Id>(
  Object.entries({
    "bench press": "0025",
    "barbell bench press": "0025",
    "flat bench press": "0025",
    "incline bench press": "0047",
    "decline bench press": "0033",
    "close grip bench press": "0030",
    squat: "0043",
    "back squat": "0043",
    "barbell squat": "0043",
    "front squat": "0042",
    deadlift: "0032",
    "romanian deadlift": "0085",
    rdl: "0085",
    "sumo deadlift": "0117",
    "lat pulldown": "2330",
    "lat pull down": "2330",
    pulldown: "2330",
    shrug: "0095",
    shrugs: "0095",
    "overhead press": "0091",
    "military press": "0091",
    "shoulder press": "0091",
    "barbell row": "0027",
    "bent over row": "0027",
    "dumbbell row": "0292",
    "one arm dumbbell row": "0292",
    "leg curl": "0586",
    "lying leg curl": "0586",
    "seated leg curl": "0586",
    "leg press": "0739",
    "leg extension": "0585",
    "calf raise": "1372",
    "standing calf raise": "1372",
    "seated calf raise": "0088",
    "lateral raise": "0334",
    "side raise": "0334",
    "reverse fly": "0348",
    "rear delt fly": "0348",
    "bicep curl": "0294",
    "biceps curl": "0294",
    "dumbbell curl": "0294",
    "preacher curl": "0070",
    "barbell curl": "0031",
    "tricep pushdown": "0241",
    "triceps pushdown": "0241",
    pushdown: "0241",
    skullcrusher: "0060",
    "skull crusher": "0060",
    "lying triceps extension": "0061",
    lunge: "0054",
    lunges: "0054",
    "cable crossover": "1269",
    "cable cross over": "1269",
  } satisfies Record<string, Id>).map(([name, id]) => [keyOf(name), id]),
);

/**
 * Find the dataset exercise a foreign name refers to, or null.
 *
 * Curated alias first, then an exact word-bag match, then entries that contain every
 * word of the query — but only when exactly one candidate is that close. Guessing
 * between "barbell bench press" and "dumbbell bench press" would file years of training
 * under the wrong lift, which is worse than leaving it as a custom exercise the user can
 * see and fix.
 */
export function matchExercise(name: string | null | undefined): Id | null {
  const idx = buildIndex();
  const w = wordsOf(name);

  if (w.length === 0) {
    return null;
  }

  // Compared as a sorted bag of words, so "Squat (Barbell)" finds the 'barbell squat'
  // alias — the exporters disagree about whether the equipment leads or trails.
  const sorted = w.slice().toSorted().join(" ");
  const aliased = ALIAS_EX.get(sorted);

  if (aliased && EXIDX[aliased]) {
    return aliased;
  }

  const exact = idx.exact.get(sorted);

  if (exact) {
    return exact;
  }

  const q = new Set(w);
  let best: Id | null = null;
  let bestExtra = Infinity;
  let ties = 0;

  for (const c of idx.all) {
    let ok = true;

    for (const word of q) {
      if (!c.set.has(word)) {
        ok = false;
        break;
      }
    }

    if (!ok) {
      continue;
    }

    const extra = c.n - q.size;

    if (extra > 2) {
      continue;
    }

    if (extra < bestExtra) {
      best = c.id;
      bestExtra = extra;
      ties = 1;
    } else if (extra === bestExtra) {
      ties++;
    }
  }

  return ties === 1 ? best : null;
}

// Categories the exporters use -> the dataset's body parts, for exercises we invent.
const CATEGORY_BP = new Map<string, string>(
  Object.entries({
    chest: "chest",
    back: "back",
    lats: "back",
    shoulders: "shoulders",
    delts: "shoulders",
    legs: "upper legs",
    quads: "upper legs",
    hamstrings: "upper legs",
    glutes: "upper legs",
    calves: "lower legs",
    abs: "waist",
    core: "waist",
    obliques: "waist",
    arms: "upper arms",
    biceps: "upper arms",
    triceps: "upper arms",
    forearms: "lower arms",
    cardio: "cardio",
    "full body": "upper legs",
    olympic: "upper legs",
    neck: "neck",
  } satisfies Record<string, string>),
);

/* ----------------------------------------------------------- conversion --- */

const textValue = validation.parser(
  validation.fallback(
    validation.union([
      validation.string(),
      validation.pipe(validation.number(), validation.transform(String)),
    ]),
    "",
  ),
);

const num = (v: string | undefined) => {
  const n = parseFloat(textValue(v).replace(",", "."));

  return isFinite(n) ? n : 0;
};

// An effort rating out of someone else's export. A blank cell means "not rated" and has to
// stay absent rather than becoming 0 — and 0 itself means opposite things on the two scales:
// RIR 0 is a set taken to failure and worth keeping, while RPE has no 0 (the scale is 1–10),
// so an app writing 0 for "nothing here" must not be read as an effort. Ratings above the
// scale are capped rather than dropped — the set was still rated, just written oddly.
const effortNum = (raw: string | undefined, zeroMeansRated: boolean): number | null => {
  const s = textValue(raw).trim();

  if (!s) {
    return null;
  }

  const n = parseFloat(s.replace(",", "."));

  if (!isFinite(n) || n < 0 || (n === 0 && !zeroMeansRated)) {
    return null;
  }

  return Math.min(10, Math.round(n * 100) / 100);
};

function weightUnit(text = ""): Unit | "" {
  const value = text.toLowerCase().trim();

  return value.startsWith("lb") ? "lb" : value.startsWith("kg") ? "kg" : "";
}

function importedLoad(value: number, from: Unit | "", to: Unit): number {
  return from && from !== to ? Math.round(convertLoad(value, from, to) * 10) / 10 : value;
}

const p2 = (n: string | number) => String(n).padStart(2, "0");

const MON = new Map<string, number>(
  Object.entries({
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
  } satisfies Record<string, number>),
);

/** "2020-12-30 18:51:52" · "2024-03-07" · "22 Dec 2025, 08:00" · "07/03/2024" -> { d, t } */
// eslint-disable-next-line anti-slop/no-unknown-parameters -- Import timestamps are untrusted; textValue validates scalar representation before date-pattern parsing returns a typed date or null.
export function parseWhen(s: unknown): When | null {
  const v = textValue(s).trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);

  if (m) {
    return { d: `${m[1]}-${p2(m[2])}-${p2(m[3])}`, t: hm(m[4], m[5], m[6]) };
  }

  m = v.match(
    /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
  );

  const dayFirstMonth = m ? MON.get(m[2].toLowerCase()) : undefined;

  if (m && dayFirstMonth) {
    return {
      d: `${m[3]}-${p2(dayFirstMonth)}-${p2(m[1])}`,
      t: hm(m[4], m[5], m[6]),
    };
  }

  m = v.match(
    /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
  );

  const monthFirstMonth = m ? MON.get(m[1].toLowerCase()) : undefined;

  if (m && monthFirstMonth) {
    return {
      d: `${m[3]}-${p2(monthFirstMonth)}-${p2(m[2])}`,
      t: hm(m[4], m[5], m[6]),
    };
  }

  // Day-first when ambiguous: FitNotes/Strong/Hevy all write unambiguous dates, so a
  // bare numeric one came through a spreadsheet, and those are usually European.
  m = v.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:[, ]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);

  if (m) {
    const [, a, b, y] = m;

    const day = +a > 12 ? a : +b > 12 ? b : a;
    const mon = day === a ? b : a;

    return { d: `${y}-${p2(mon)}-${p2(day)}`, t: hm(m[4], m[5], m[6]) };
  }

  return null;
}

const hm = (h?: string, mi = "0", sec = "0") =>
  h === undefined ? null : (Number(h) * 3600 + Number(mi) * 60 + Number(sec)) * 1000;

function localTime(d: IsoDate, offset: number) {
  const date = new Date(d + "T00:00:00");

  return date.setHours(0, 0, 0, offset);
}

function compareSessions(a: Workout, b: Workout) {
  return a.d.localeCompare(b.d) || a.start - b.start;
}

/** "HH:MM:SS" · "MM:SS" · "90" -> minutes */
function toMinutes(v: string | undefined): number {
  const s = textValue(v).trim();

  if (!s) {
    return 0;
  }

  if (s.includes(":")) {
    const p = s.split(":").map((x) => parseInt(x, 10) || 0);
    const [first = 0, second = 0, third = 0] = p;
    const sec = p.length === 3 ? first * 3600 + second * 60 + third : first * 60 + second;

    return Math.round((sec / 60) * 10) / 10;
  }

  const m = s.match(/(\d+)\s*h/i);
  const mm = s.match(/(\d+)\s*m/i); // Strong's "2h 38m"

  if (m || mm) {
    return (m ? Number(m[1] || 0) * 60 : 0) + (mm ? Number(mm[1] || 0) : 0);
  }

  return Math.round(num(s) * 10) / 10;
}

const KM = new Map<string, number>(
  Object.entries({
    m: 0.001,
    km: 1,
    cm: 0.00001,
    in: 0.0000254,
    ft: 0.0003048,
    yd: 0.0009144,
    mi: 1.609344,
  } satisfies Record<string, number>),
);

const toKm = (v: string | undefined, unit: string | undefined) =>
  num(v) * (KM.get(textValue(unit).toLowerCase().trim()) ?? 1);

/* --------------------------------------------------------------- parse ---- */

// Rows in flight carry the row's own weight unit (`u`) into the conversion pass below;
// it never reaches the stored set.
type RowSet = SetFields & { done: boolean; u?: "" | Unit };

/**
 * Read an export into workouts Set & Signal understands, WITHOUT touching state — the caller
 * shows the summary for confirmation first. Nothing here throws on a bad row: a history
 * of several thousand sets will contain oddities, and losing the file over one of them
 * helps nobody. Bad rows are counted and reported instead.
 */
export function parseWorkoutCSV(
  // eslint-disable-next-line anti-slop/no-unknown-parameters -- File-import boundary retains arbitrary input, then normalizes and validates CSV/XML grammar and numeric fields before producing domain entries.
  text: unknown,
  { unit = "lb" }: ParseImportProps = {},
): WorkoutsImport {
  const rows = parseCSV(text);

  if (rows.length < 2) {
    return { error: "empty" };
  }

  const [headerRow, ...dataRows] = rows;

  const map = mapHeader(headerRow);
  const source = detectSource(headerRow);

  const dateCol =
    map.date === undefined
      ? map.startTime !== undefined
        ? ("startTime" as const)
        : null
      : ("date" as const);

  if (!dateCol || map.exercise === undefined) {
    return { error: "unrecognised" };
  }

  const resolved = new Map<string, Id | null>(); // exercise name -> dataset id | null, resolved once

  const sessions = new Map<string, Session>();

  const created = new Map<string, CustomEx>();
  const unmatched = new Set<string>();
  let sets = 0;
  let skipped = 0;
  let rpeSets = 0;
  let rirSets = 0;
  let sawLb = false;
  let sawKg = false;

  const cell = (r: string[], f: string) => (map[f] === undefined ? "" : (r[map[f]] ?? "").trim());

  for (const r of dataRows) {
    const name = cell(r, "exercise");
    const when = parseWhen(cell(r, dateCol));

    if (!name || !when) {
      skipped++;
      continue;
    }

    // explicit kg/lb columns beat a generic column plus a unit column
    let w = 0;
    let rowUnit: "" | Unit = "";

    if (map.weightKg !== undefined && cell(r, "weightKg")) {
      w = num(cell(r, "weightKg"));
      rowUnit = "kg";
    } else if (map.weightLb !== undefined && cell(r, "weightLb")) {
      w = num(cell(r, "weightLb"));
      rowUnit = "lb";
    } else {
      w = num(cell(r, "weight"));
      rowUnit = weightUnit(cell(r, "weightUnit"));
    }

    if (rowUnit === "lb") {
      sawLb = true;
    }

    if (rowUnit === "kg") {
      sawKg = true;
    }

    const reps = Math.round(num(cell(r, "reps")));
    const secs = num(cell(r, "seconds"));
    const mins = secs > 0 ? Math.round((secs / 60) * 10) / 10 : toMinutes(cell(r, "time"));

    const km =
      map.distanceKm !== undefined && cell(r, "distanceKm")
        ? num(cell(r, "distanceKm"))
        : toKm(cell(r, "distance"), cell(r, "distanceUnit"));

    if (!w && !reps && !mins && !secs && !km) {
      skipped++;
      continue;
    }

    const key = keyOf(name);
    let id = resolved.get(key);

    if (id === undefined) {
      id = matchExercise(name);
      resolved.set(key, id);
    }

    // Strong repeats the session duration on every row. Its set seconds
    // and explicit zero reps distinguish holds and failed lifts from cardio.
    const mode = cell(r, "mode").toLowerCase();
    const hasWeight = !!(cell(r, "weight") || cell(r, "weightKg") || cell(r, "weightLb"));
    const timed = mode === "time" || (secs > 0 && !cell(r, "reps") && hasWeight && !mode && !km);

    const isCardioRow =
      mode === "cardio" ||
      (!mode && !timed && !reps && (km > 0 || (!w && mins > 0 && !cell(r, "reps"))));

    if (!id) {
      let c = created.get(key);

      if (!c) {
        c = {
          id: "im" + uid(),
          n: name.toLowerCase(),
          custom: true,
          eq: "custom",
          tg: "",
          desc: "",
          bp:
            CATEGORY_BP.get(cell(r, "category").toLowerCase()) ||
            (isCardioRow ? "cardio" : "upper legs"),
        };
        created.set(key, c);
        unmatched.add(name);
      }

      id = c.id;
    }

    const speedNote = source === "Strong" ? /^(\d+(?:\.\d+)?) km\/h$/.exec(cell(r, "note")) : null;

    const set: RowSet = isCardioRow
      ? {
          min: mins,
          speed:
            km > 0 && mins > 0 ? Math.round((km / (mins / 60)) * 10) / 10 : num(speedNote?.[1]),
          done: true,
        }
      : timed
        ? { w, sec: secs || Math.round(mins * 60), done: true, u: rowUnit }
        : { w, r: reps, done: true, u: rowUnit };

    // The app gives RIR precedence when a file carries both effort scales.
    if (!isCardioRow) {
      // Our Strong-style export marks warm-ups in notes. An explicit set type wins.
      const setType = cell(r, "setType");

      if (setType ? /warm/i.test(setType) : source === "Strong" && cell(r, "note") === "warm-up") {
        set.wu = true;
      }

      const rir = effortNum(cell(r, "rir"), true);
      const rpe = rir == null ? effortNum(cell(r, "rpe"), false) : null;

      if (rir != null) {
        set.rir = rir;
        rirSets++;
      } else if (rpe != null) {
        set.rpe = rpe;
        rpeSets++;
      }
    }

    const sessionKey = `${when.d}/${when.t ?? "date-only"}`;
    let session = sessions.get(sessionKey);

    if (!session) {
      session = {
        d: when.d,
        ex: new Map(),
        name: cell(r, "workoutName") || "",
        start: when.t,
        end: null,
      };
      sessions.set(sessionKey, session);
    }

    if (!session.name) {
      session.name = cell(r, "workoutName") || "";
    }

    if (map.endTime !== undefined) {
      const e = parseWhen(cell(r, "endTime"));

      if (e?.t != null) {
        session.end = localTime(e.d, e.t);
      }
    } else if (source === "Strong" && when.t !== null) {
      const duration = cell(r, "time").match(/^(\d+):(\d{2}):(\d{2})$/);

      if (duration) {
        session.end = localTime(when.d, when.t) + (hm(duration[1], duration[2], duration[3]) ?? 0);
      }
    }

    const exerciseSets = session.ex.get(id);

    if (exerciseSets) {
      exerciseSets.push(set);
    } else {
      session.ex.set(id, [set]);
    }

    sets++;
  }

  const fileUnit: "" | Unit = sawLb && !sawKg ? "lb" : sawKg && !sawLb ? "kg" : "";
  const mixedUnits = sawLb && sawKg;

  const converted = (!!fileUnit && fileUnit !== unit) || mixedUnits;

  const dateOnlyIds = new Set<Id>();

  const workouts = [...sessions.values()]
    .map((session): Workout => {
      const entries = [...session.ex.entries()].map(([id, ss]): WorkoutEntry => {
        // the transient unit marker is stripped here, before anything is stored
        const convertedSets = ss.map(({ u, ...set }): LoggedSet => {
          if (set.min !== undefined || set.speed !== undefined) {
            return { done: set.done, min: set.min || 0, speed: set.speed || 0 };
          }

          const w = importedLoad(set.w ?? 0, u || fileUnit, unit);

          const loadedSet: RepsSet | TimeSet =
            set.sec === undefined
              ? { done: set.done, w, r: set.r ?? 0 }
              : { done: set.done, w, sec: set.sec };

          if (set.wu && "r" in loadedSet) {
            loadedSet.wu = true;
          }

          if (set.rir != null) {
            loadedSet.rir = set.rir;
          }

          if (set.rpe != null) {
            loadedSet.rpe = set.rpe;
          }

          return loadedSet;
        });

        return { id, sets: convertedSets, topW: sessionLoad({ sets: convertedSets }) || null };
      });

      const start = localTime(session.d, session.start ?? 18 * 3600000);
      const id = "iw" + uid();

      if (session.start === null) {
        dateOnlyIds.add(id);
      }

      return {
        id,
        d: session.d,
        start,
        end: Math.max(start, session.end ?? start),
        routineId: null,
        name: session.name || "Imported",
        entries,
        prs: [],
        vol: workoutVolume({ entries }),
      };
    })
    .toSorted(compareSessions);

  return {
    kind: "workouts",
    source,
    workouts,
    dateOnlyIds,
    customEx: [...created.values()],
    matched: new Set([...resolved.values()].filter(Boolean)).size,
    created: created.size,
    unmatchedNames: [...unmatched].toSorted(),
    sets,
    skipped,
    fileUnit,
    mixedUnits,
    converted,
    rpeSets,
    rirSets,
    from: workouts[0]?.d ?? null,
    to: workouts.at(-1)?.d ?? null,
  };
}

/* ------------------------------------------------------- body weight ------ */

/**
 * Body-weight history from Apple Health, or any CSV with a date and a weight.
 *
 * Health's own export is one big `export.xml` — often several hundred MB, nearly all of
 * it step counts and heart rate. Building a DOM would blow up the tab, so the body-mass
 * records are pulled out with a scan instead. Health writes weights in the unit the
 * phone is set to and labels each record, so the unit is read per record.
 */
export function parseBodyweight(
  // eslint-disable-next-line anti-slop/no-unknown-parameters -- File-import boundary retains arbitrary input, then normalizes and validates CSV/XML grammar and numeric fields before producing domain entries.
  text: unknown,
  { unit = "lb" }: ParseImportProps = {},
): WeightsImport {
  const s = String(text);
  const out = new Map<IsoDate, OutValue>(); // iso date -> weigh-in (one per day, the last)
  const apple = s.includes("HKQuantityTypeIdentifierBodyMass");

  if (apple) {
    const re = /<Record[^>]*type="HKQuantityTypeIdentifierBodyMass"[^>]*>/g;
    let m: RegExpExecArray | null;

    while ((m = re.exec(s))) {
      const tag = m[0];
      const val = /value="([\d.]+)"/.exec(tag);
      const dt = /startDate="([^"]+)"/.exec(tag) || /creationDate="([^"]+)"/.exec(tag);
      const u = /unit="([^"]+)"/.exec(tag);

      if (!val || !dt) {
        continue;
      }

      const when = parseWhen(dt[1]);

      if (!when) {
        continue;
      }

      out.set(when.d, {
        u: weightUnit(u?.[1]),
        w: parseFloat(val[1]),
        t: new Date(dt[1]).getTime() || null,
      });
    }
  } else {
    const rows = parseCSV(s);

    if (rows.length < 2) {
      return { error: "empty" };
    }

    const headerRow = rows[0];

    const map = mapHeader(headerRow);
    // a weight-only CSV: whichever weight column it has
    const wCol = map.weightKg ?? map.weightLb ?? map.weight;
    const dCol = map.date ?? map.startTime;

    if (wCol === undefined || dCol === undefined) {
      return { error: "unrecognised" };
    }

    const columnUnit = map.weightKg !== undefined ? "kg" : map.weightLb !== undefined ? "lb" : "";

    for (let i = 1; i < rows.length; i++) {
      const when = parseWhen(rows[i]?.[dCol] ?? "");
      const w = num(rows[i]?.[wCol]);

      if (!when || !w) {
        continue;
      }

      const rowUnit = map.weightUnit === undefined ? "" : weightUnit(rows[i]?.[map.weightUnit]);
      out.set(when.d, { w, u: columnUnit || rowUnit, t: localTime(when.d, when.t ?? 0) });
    }
  }

  if (out.size === 0) {
    return { error: "unrecognised" };
  }

  const units = new Set([...out.values()].map((entry) => entry.u));
  units.delete("");
  const mixedUnits = units.size > 1;
  const fileUnit = mixedUnits ? "" : (units.values().next().value ?? "");
  const converted = mixedUnits || (!!fileUnit && fileUnit !== unit);

  const dates = [...out.keys()].toSorted();
  const firstDate = dates[0];
  const lastDate = dates.at(-1);

  if (!firstDate || !lastDate) {
    return { error: "unrecognised" };
  }

  return {
    kind: "bodyweight",
    source: apple ? "Apple Health" : "CSV",
    mixedUnits,
    bodyweight: dates.flatMap((d) => {
      const entry = out.get(d);

      if (!entry) {
        return [];
      }

      const w = importedLoad(entry.w, entry.u || fileUnit, unit);

      return [{ d, w: Math.round(w * 10) / 10, t: entry.t ?? localTime(d, 0) }];
    }),
    fileUnit,
    converted,
    from: firstDate,
    to: lastDate,
  };
}

/** Sniff the file and parse it as whatever it is. */
// eslint-disable-next-line anti-slop/no-unknown-parameters -- Import dispatcher normalizes untrusted input and immediately delegates to the CSV/XML domain parsers.
export function parseImport(text: unknown, opts?: ParseImportProps): ParseResult {
  const s = String(text);

  if (s.includes("HKQuantityTypeIdentifier") || /^\s*</.test(s)) {
    return parseBodyweight(s, opts);
  }

  const asWorkouts = parseWorkoutCSV(s, opts);

  if (!("error" in asWorkouts)) {
    return asWorkouts;
  }

  const asWeights = parseBodyweight(s, opts);

  return "error" in asWeights ? asWorkouts : asWeights;
}

/* --------------------------------------------------------------- merge ---- */

type ParsedWorkouts = Extract<WorkoutsImport, { kind: "workouts" }>;

const startKey = (w: Workout) => `${w.d}/${Math.floor(w.start / 1000)}`;

// CSV timestamps have second precision. Legacy date-only rows cannot identify a
// second session, so keep the existing workout on an occupied day.
export function newWorkouts(existing: Workout[], parsed: ParsedWorkouts) {
  const days = new Set(existing.map((w) => w.d));
  const starts = new Set(existing.map(startKey));

  return parsed.workouts.filter((w) =>
    parsed.dateOnlyIds.has(w.id) ? !days.has(w.d) : !starts.has(startKey(w)),
  );
}

export function mergeImport(
  state: Pick<AppState, "bodyweight" | "customEx" | "exWeights" | "workouts">,
  parsed: ParseResult,
) {
  // callers pass a confirmed parse; an error result simply merges nothing
  if ("kind" in parsed && parsed.kind === "bodyweight") {
    const have = new Set(state.bodyweight.map((b) => b.d));
    const fresh = parsed.bodyweight.filter((b) => !have.has(b.d));
    state.bodyweight = [...state.bodyweight, ...fresh].toSorted((a, b) => (a.d < b.d ? -1 : 1));

    return {
      added: fresh.length,
      skipped: parsed.bodyweight.length - fresh.length,
    };
  }

  if ("kind" in parsed && parsed.kind === "workouts") {
    // The parser creates temporary IDs. Later exports of the same lift must
    // extend its history without modifying the import preview or its callers.
    const byName = new Map(
      state.customEx.map((exercise) => [exercise.n.trim().toLowerCase(), exercise.id]),
    );

    const remap = new Map<Id, Id>();

    for (const exercise of parsed.customEx) {
      const existing = byName.get(exercise.n.trim().toLowerCase());

      if (existing) {
        remap.set(exercise.id, existing);
      }
    }

    const fresh = newWorkouts(state.workouts, parsed).map((workout) => ({
      ...workout,
      entries: workout.entries.map((entry) => ({ ...entry, id: remap.get(entry.id) ?? entry.id })),
    }));

    const used = new Set(fresh.flatMap((w) => w.entries.map((e) => e.id)));

    const customs = parsed.customEx.filter(
      (c) => used.has(c.id) && !remap.has(c.id) && !EXIDX[c.id],
    );

    state.customEx = [...state.customEx, ...customs];
    state.workouts = [...state.workouts, ...fresh].toSorted(compareSessions);

    // A backfilled session must not replace a later load from the same day.
    const imported = new Set(fresh.map((w) => w.id));

    for (let i = state.workouts.length - 1; i >= 0 && used.size; i--) {
      const w = state.workouts[i];

      for (const e of w.entries) {
        if (!used.has(e.id)) {
          continue;
        }

        const mx = sessionLoad(e);

        if (mx <= 0) {
          continue;
        }

        used.delete(e.id);
        const cur = state.exWeights[e.id];

        if (imported.has(w.id) && (!cur || w.d >= cur.d)) {
          state.exWeights[e.id] = { w: mx, d: w.d };
        }
      }
    }

    return {
      added: fresh.length,
      skipped: parsed.workouts.length - fresh.length,
    };
  }

  return { added: 0, skipped: 0 };
}
