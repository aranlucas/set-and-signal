import { currentGym } from "@/domain/training/programs";
import { useState } from "react";
import { allExercises, searchExercises } from "@/domain/exercises/exercises";
import { defaultConfig, modeOf, cleanupSg } from "@/domain/training/history";
import {
  SESSION_EQUIPMENT,
  adaptSession,
  fitSession,
  createSessionRoutine,
  validSessionConfig,
  validSessionConstraints,
  estimateSessionMinutes,
  type SessionChoice,
} from "@/domain/training/session-planner";
import { CURATED, curatedRoutines } from "@/features/plan/curated";
import {
  createStartingStrengthPlan,
  suggestedStartingWeights,
  STARTING_STRENGTH_LIFTS,
} from "@/domain/training/starting-strength";
import { uid, weekdayFromNumber } from "@/shared/lib/format";
import type { Routine, ExConfig, AppState } from "@/shared/lib/types";
import { Button, Row, Card, Input, Info, Title, type ScreenProps } from "./ui";
import { nameOf } from "./model";

interface PickerProps extends ScreenProps {
  pick?: (id: string) => void;
}

export function Library({ state, save, pick }: PickerProps) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(18);
  const [custom, setCustom] = useState("");
  const list = searchExercises(allExercises(state), query);

  return (
    <>
      <Card>
        <Title>Exercise library</Title>
        <Input
          label="Search by name, equipment or muscle"
          value={query}
          set={(text) => {
            setQuery(text);
            setLimit(18);
          }}
        />
        <Info>{list.length} matches</Info>
        <Input label="Custom exercise" value={custom} set={setCustom} />
        <Button
          disabled={!custom.trim()}
          onPress={() => {
            const id = uid();
            save((d) => {
              d.customEx.push({ id, n: custom.trim(), bp: "other", custom: true });
            });
            setQuery(custom.trim());
            setCustom("");
          }}
        >
          Create exercise
        </Button>
      </Card>
      {list.slice(0, limit).map((ex) => (
        <Card key={ex.id}>
          <Title>{ex.n}</Title>
          <Info>
            {[ex.bp, ex.eq, ex.tg, "sm" in ex ? ex.sm.join(", ") : ex.desc]
              .filter(Boolean)
              .join(" · ")}
          </Info>
          {pick ? <Button onPress={() => pick(ex.id)}>Add {ex.n}</Button> : null}
        </Card>
      ))}
      {limit < list.length ? (
        <Button onPress={() => setLimit(limit + 30)}>More exercises</Button>
      ) : null}
    </>
  );
}

interface EditorProps extends ScreenProps {
  routine?: Routine;
}

interface ConfigProps {
  cfg: ExConfig;
  change: (next: ExConfig) => void;
  unit: string;
}

function Target({ cfg, change, unit }: ConfigProps) {
  const mode = modeOf(cfg);

  const numbers = (
    key:
      | "trainingMax"
      | "backoff"
      | "backoffReps"
      | "maxSets"
      | "sets"
      | "weight"
      | "reps"
      | "sec"
      | "min"
      | "speed"
      | "inc"
      | "repsMin"
      | "repsMax",
    label: string,
  ) => (
    <Input
      key={key}
      number
      label={label}
      value={cfg[key] === undefined ? "" : String(cfg[key])}
      set={(text) => {
        const n = Number(text.replace(",", "."));

        if (Number.isFinite(n) && n >= 0 && n <= 10000) {
          change({ ...cfg, [key]: text ? n : undefined });
        }
      }}
    />
  );

  return (
    <>
      <Row>
        {(["reps", "time", "cardio"] as const).map((value) => (
          <Button
            key={value}
            active={mode === value}
            onPress={() => change({ id: cfg.id, ...defaultConfig(cfg.id, value), mode: value })}
          >
            {value}
          </Button>
        ))}
      </Row>
      <Row>
        {numbers("sets", "Sets")}
        {mode === "reps"
          ? numbers("reps", cfg.side ? "Total reps (both sides)" : "Reps")
          : mode === "time"
            ? numbers("sec", "Seconds")
            : numbers("min", "Minutes")}
        {mode === "cardio" ? numbers("speed", "km/h") : numbers("weight", unit)}
      </Row>
      {mode !== "cardio" ? (
        <>
          <Info>Progression</Info>
          <Row>
            {(mode === "time"
              ? (["off", "time"] as const)
              : (["off", "linear", "double", "greyskull"] as const)
            ).map((policy) => (
              <Button
                key={policy}
                active={!cfg.program && cfg.prog === policy}
                onPress={() => change({ ...cfg, program: undefined, prog: policy })}
              >
                {policy}
              </Button>
            ))}
          </Row>
          {mode === "reps" ? (
            <>
              <Row>
                {(["531", "block", "triple"] as const).map((program) => (
                  <Button
                    key={program}
                    active={cfg.program === program}
                    onPress={() => change({ ...cfg, program, prog: "off", backoff: undefined })}
                  >
                    {program === "531"
                      ? "5/3/1"
                      : program === "block"
                        ? "Accumulation / intensification"
                        : "Triple progression"}
                  </Button>
                ))}
              </Row>
              {cfg.program === "triple" ? (
                numbers("maxSets", "Maximum sets")
              ) : cfg.program ? (
                <>
                  {numbers("trainingMax", "Training max (" + unit + ")")}
                  <Info>Four sessions per cycle. Increment applies after each cycle.</Info>
                </>
              ) : null}
              {!cfg.program ? (
                <Row>
                  {numbers("backoff", "Back-off % of top set")}
                  {cfg.backoff ? numbers("backoffReps", "Back-off reps") : null}
                </Row>
              ) : null}
              <Info>AMRAP · as many reps as possible</Info>
              <Row>
                {([undefined, "last", "all"] as const).map((value) => (
                  <Button
                    key={value ?? "none"}
                    active={cfg.failure === value}
                    onPress={() => change({ ...cfg, failure: value })}
                  >
                    {value === "all" ? "All sets" : value ? "Last set" : "Program default"}
                  </Button>
                ))}
              </Row>
            </>
          ) : null}
          <Row>
            {numbers("inc", "Increment")}
            {mode === "reps" ? (
              <>
                {numbers("repsMin", "Minimum reps")}
                {numbers("repsMax", "Maximum reps")}
              </>
            ) : null}
          </Row>
          <Row>
            <Button
              active={!!cfg.bodyweight}
              onPress={() => change({ ...cfg, bodyweight: !cfg.bodyweight })}
            >
              Bodyweight
            </Button>
            <Button active={!!cfg.side} onPress={() => change({ ...cfg, side: !cfg.side })}>
              Per side
            </Button>
          </Row>
        </>
      ) : null}
    </>
  );
}

function removeRoutine(d: AppState, id: string) {
  d.routines = d.routines.filter((item) => item.id !== id);

  for (const items of Object.values(d.week)) {
    if (items) {
      for (let i = items.length - 1; i >= 0; i--) {
        if (items[i].routineId === id) {
          items.splice(i, 1);
        }
      }
    }
  }

  for (const [date, day] of Object.entries(d.dayPlan)) {
    if (!day.sessions) {
      continue;
    }

    day.sessions = day.sessions.filter((s) => s.routineId !== id);

    if (!day.sessions.length) {
      delete d.dayPlan[date];
    }
  }
}

export function Editor(props: EditorProps) {
  const { state, routine, save } = props;

  const [draft, set] = useState<Routine>(
    () => routine ?? { id: uid(), name: "", emoji: "barbell", ex: [] },
  );

  const [backup, selectBackup] = useState<number | null>(null);
  const [adding, choose] = useState(false);
  const [confirm, ask] = useState(false);
  const change = (ex: ExConfig[]) => set({ ...draft, ex });

  if (adding || backup !== null) {
    return (
      <>
        <Button
          onPress={() => {
            choose(false);
            selectBackup(null);
          }}
        >
          Back to routine
        </Button>
        <Library
          {...props}
          pick={(id) => {
            if (backup !== null) {
              const cfg = draft.ex[backup];

              if (id !== cfg.id) {
                change(
                  draft.ex.with(backup, {
                    ...cfg,
                    backups: [...new Set([...(cfg.backups ?? []), id])],
                  }),
                );
              }

              selectBackup(null);

              return;
            }

            change([...draft.ex, { id, ...defaultConfig(id) }]);
            choose(false);
          }}
        />
      </>
    );
  }

  return (
    <>
      <Card>
        <Title>{routine ? "Edit routine" : "New routine"}</Title>
        <Input label="Routine name" value={draft.name} set={(name) => set({ ...draft, name })} />
        <Input
          label="Routine notes"
          value={draft.note ?? ""}
          set={(note) => set({ ...draft, note })}
        />
        <Info>
          {draft.ex.length} exercises · {estimateSessionMinutes(draft.ex, state.restSec)} min
        </Info>
      </Card>
      {draft.ex.map((cfg, index) => (
        <Card key={cfg.id + "-" + index}>
          <Title>
            {index + 1}. {nameOf(cfg.id)}
          </Title>
          <Input
            label="Exercise instructions"
            value={cfg.cue ?? ""}
            set={(cue) => change(draft.ex.with(index, { ...cfg, cue }))}
          />
          <Row>
            {cfg.backups?.map((id) => (
              <Button
                key={id}
                onPress={() =>
                  change(
                    draft.ex.with(index, { ...cfg, backups: cfg.backups?.filter((b) => b !== id) }),
                  )
                }
              >
                {nameOf(id)} ×
              </Button>
            ))}
            <Button onPress={() => selectBackup(index)}>Add backup exercise</Button>
          </Row>
          <Target
            cfg={cfg}
            unit={state.unit}
            change={(next) => change(draft.ex.with(index, next))}
          />
          <Row>
            {index > 0 ? (
              <>
                <Button
                  onPress={() =>
                    change(draft.ex.with(index - 1, cfg).with(index, draft.ex[index - 1]))
                  }
                >
                  Move up
                </Button>
                <Button
                  active={!!cfg.sg && draft.ex[index - 1].sg === cfg.sg}
                  onPress={() => {
                    const prev = draft.ex[index - 1];
                    const sg = prev.sg && cfg.sg === prev.sg ? undefined : (prev.sg ?? uid());
                    change(draft.ex.with(index - 1, { ...prev, sg }).with(index, { ...cfg, sg }));
                  }}
                >
                  Pair with previous
                </Button>
              </>
            ) : null}
            <Button danger onPress={() => change(draft.ex.filter((_, i) => i !== index))}>
              Remove
            </Button>
          </Row>
        </Card>
      ))}
      <Button onPress={() => choose(true)}>Add exercise</Button>
      <Button
        active
        onPress={() =>
          save((d) => {
            if (
              !draft.name.trim() ||
              draft.name.length > 60 ||
              !draft.ex.length ||
              !draft.ex.every(validSessionConfig)
            ) {
              throw new Error("Add a name and valid exercise targets before saving.");
            }

            const copy = {
              ...draft,
              name: draft.name.trim(),
              ex: draft.ex.map((cfg) => ({ ...cfg })),
            };

            cleanupSg(copy.ex);
            const at = d.routines.findIndex((r) => r.id === draft.id);

            if (at < 0) {
              d.routines.push(copy);
            } else {
              d.routines[at] = copy;
            }
          }, "plan")
        }
      >
        Save routine
      </Button>
      {routine ? (
        <Button
          danger
          onPress={() => (confirm ? save((d) => removeRoutine(d, routine.id), "plan") : ask(true))}
        >
          {confirm ? "Confirm removal from schedule" : "Delete routine"}
        </Button>
      ) : null}
    </>
  );
}

export function Templates({ save, state }: ScreenProps) {
  const [weights, setWeights] = useState(() => suggestedStartingWeights("new", state.unit));

  return (
    <>
      <Card>
        <Title>Starting strength</Title>
        <Info>
          Choose starting loads in {state.unit}. Templates append to the current schedule.
        </Info>
        <Row>
          {(["new", "some", "confident"] as const).map((level) => (
            <Button
              key={level}
              onPress={() => setWeights(suggestedStartingWeights(level, state.unit))}
            >
              {level}
            </Button>
          ))}
        </Row>
        {STARTING_STRENGTH_LIFTS.map(({ id, key }) => (
          <Input
            key={key}
            number
            label={key}
            value={String(weights[id])}
            set={(text) => {
              const n = Number(text);

              if (n >= 0 && n <= 10000) {
                setWeights({ ...weights, [id]: n });
              }
            }}
          />
        ))}
        <Button
          active
          onPress={() =>
            save((d) => {
              const plan = createStartingStrengthPlan(weights);
              d.routines.push(...plan.routines);

              for (const [key, sessions] of Object.entries(plan.week)) {
                const day = weekdayFromNumber(Number(key));

                if (day !== null && sessions) {
                  d.week[day] = [...(d.week[day] ?? []), ...sessions];
                }
              }
            }, "plan")
          }
        >
          Add strength plan
        </Button>
      </Card>
      {CURATED.map((plan) => (
        <Card key={plan.key}>
          <Title>{plan.name}</Title>
          <Info>{plan.eq.join(" · ")}</Info>
          <Info>{plan.routines.map((r) => r[0]).join(", ")}</Info>
          <Button
            onPress={() =>
              save((d) => {
                const routines = curatedRoutines(plan);
                d.routines.push(...routines);

                for (const [key, index] of Object.entries(plan.week)) {
                  const day = weekdayFromNumber(Number(key));

                  if (day !== null && routines[index]) {
                    d.week[day] = [...(d.week[day] ?? []), { routineId: routines[index].id }];
                  }
                }
              }, "plan")
            }
          >
            Add {plan.name}
          </Button>
        </Card>
      ))}
    </>
  );
}

export function Adapt({ state, save, routine }: EditorProps) {
  const [equipment, set] = useState<string[]>(currentGym(state)?.equipment ?? []);
  const [minutes, budget] = useState("45");
  const [rest, pause] = useState(String(state.restSec));
  const [choices, select] = useState<SessionChoice[]>([]);
  const limits = { equipment, budgetMin: Number(minutes), restSec: Number(rest) };

  if (!routine) {
    return <Info>Choose a routine first.</Info>;
  }

  const rows = adaptSession(routine, limits, choices);

  const time = estimateSessionMinutes(
    rows.flatMap((r) => (r.planned ? [r.planned] : [])),
    limits.restSec,
  );

  return (
    <>
      <Card>
        <Title>Adapt {routine.name}</Title>
        <Info>Keep the original and save a separate session.</Info>
        <Row>
          <Input label="Minutes" value={minutes} set={budget} number />
          <Input label="Rest seconds" value={rest} set={pause} number />
        </Row>
        <Row>
          {SESSION_EQUIPMENT.map((item) => (
            <Button
              key={item}
              active={equipment.includes(item)}
              onPress={() => {
                select([]);
                set(
                  equipment.includes(item)
                    ? equipment.filter((v) => v !== item)
                    : [...equipment, item],
                );
              }}
            >
              {item}
            </Button>
          ))}
        </Row>
        <Button
          disabled={!validSessionConstraints(limits)}
          onPress={() => select(fitSession(adaptSession(routine, limits), limits))}
        >
          Fit to time
        </Button>
        <Info>Estimated {time} min</Info>
      </Card>
      {rows.map((row, i) => (
        <Card key={row.key}>
          <Title>{nameOf(row.original.id)}</Title>
          <Info>
            {row.planned
              ? `${row.planned.sets} sets · ${nameOf(row.planned.id)}`
              : "Skipped · " + row.reason}
          </Info>
          <Row>
            {[...row.options.map((opt) => opt.id), ""].map((id) => (
              <Button
                key={id}
                active={id === row.planned?.id}
                onPress={() => {
                  const next = choices.slice();
                  next[i] = { id };
                  select(next);
                }}
              >
                {id ? nameOf(id) : "Skip"}
              </Button>
            ))}
          </Row>
        </Card>
      ))}
      <Button
        active
        onPress={() =>
          save((d) => {
            d.routines.push(
              createSessionRoutine(
                routine,
                limits,
                rows,
                uid(),
                routine.name.slice(0, 44) + " · " + minutes + " min",
              ),
            );
          }, "plan")
        }
      >
        Save adapted session
      </Button>
    </>
  );
}
