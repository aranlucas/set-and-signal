import { currentGym } from "@/domain/training/programs";
import { useDeferredValue, useMemo, useState } from "react";
import { Column, Text } from "../components/compose";
import { weight } from "../components/layout";
import type { ReactNode } from "react";
import { barWeightFor } from "@/domain/training/plates";
import { policyFor } from "@/domain/training/progression";
import { getSnapshot } from "../data/store";
import type { WorkoutKind } from "../domain/workout";
import {
  copyRoutine,
  liftingRoutine,
  routineDays,
  removeRoutine,
  saveRoutine,
  togglePair,
  validTarget,
} from "./routine-draft";
import { allExercises, searchExercises } from "@/domain/exercises/exercises";
import { defaultConfig, modeOf, sideReps } from "@/domain/training/history";
import {
  SESSION_EQUIPMENT,
  adaptSession,
  fitSession,
  createSessionRoutine,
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
import type { Routine, ExConfig, Weekday } from "@/shared/lib/types";
import {
  Button,
  Row,
  Card,
  Input,
  Info,
  Title,
  DayPicker,
  Rule,
  useColors,
  Inline,
  PlanPage,
  type ScreenProps,
} from "./ui";
import { nameOf } from "./model";

interface PickerProps extends ScreenProps {
  pick?: (id: string) => void;
}

export function Library({ state, save, pick }: PickerProps) {
  const c = useColors();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(18);
  const [creating, create] = useState(false);
  const [custom, setCustom] = useState("");
  const deferred = useDeferredValue(query);
  const exercises = useMemo(() => allExercises({ customEx: state.customEx }), [state.customEx]);

  const list = useMemo(
    () => (deferred.trim() ? searchExercises(exercises, deferred) : exercises),
    [exercises, deferred],
  );

  return (
    <>
      <Card>
        <Title>Exercise library</Title>
        <Input
          label="Search by name, equipment or muscle"
          placeholder="Try squat, dumbbell or chest"
          value={query}
          set={(text) => {
            setQuery(text);
            setLimit(18);
          }}
        />
        <Inline between>
          <Info>{deferred !== query ? "Searching…" : list.length + " matches"}</Info>
          <Button
            plain
            onPress={() => {
              setCustom(query);
              create(!creating);
            }}
          >
            {creating ? "Cancel" : "Custom exercise"}
          </Button>
        </Inline>
        {creating ? (
          <>
            <Input label="Exercise name" maxLength={80} value={custom} set={setCustom} />
            <Button
              primary
              disabled={!custom.trim()}
              onPress={() => {
                const id = uid();
                save((d) => {
                  d.customEx.push({ id, n: custom.trim(), bp: "other", custom: true });
                });
                setQuery(custom.trim());
                create(false);
              }}
            >
              Create exercise
            </Button>
          </>
        ) : null}
        {pick && !query && !creating ? (
          <>
            <Rule />
            <Info>5×5 lifts</Info>
            <Row>
              {STARTING_STRENGTH_LIFTS.map(({ id, key }) => (
                <Button key={id} onPress={() => pick(id)}>
                  {key[0].toUpperCase() + key.slice(1)}
                </Button>
              ))}
            </Row>
          </>
        ) : null}
      </Card>
      {list.length ? (
        <Card>
          {list.slice(0, limit).map((ex, i) => (
            <Column key={ex.id} verticalArrangement={{ spacedBy: 10 }}>
              {i ? <Rule /> : null}
              <Inline>
                <Column modifiers={[weight(1)]} verticalArrangement={{ spacedBy: 4 }}>
                  <Text color={c.onSurface} style={{ fontSize: 16, fontWeight: "600" }}>
                    {ex.n}
                  </Text>
                  <Info>
                    {[ex.bp, ex.eq, ex.tg, !pick && ("sm" in ex ? ex.sm.join(", ") : ex.desc)]
                      .filter(Boolean)
                      .join(" · ")}
                  </Info>
                </Column>
                {pick ? (
                  <Button
                    label={"Add " + ex.n}
                    disabled={deferred !== query}
                    onPress={() => pick(ex.id)}
                  >
                    Add
                  </Button>
                ) : null}
              </Inline>
            </Column>
          ))}
        </Card>
      ) : null}
      {limit < list.length ? (
        <Button onPress={() => setLimit(limit + 30)}>More exercises</Button>
      ) : null}
    </>
  );
}

interface EditorProps extends ScreenProps {
  routine?: Routine;
  copy?: Routine;
  workout?: WorkoutKind;
}

interface ConfigProps {
  cfg: ExConfig;
  change: (next: ExConfig) => void;
  unit: string;
  advanced: boolean;
  routine: Routine;
  name: string;
}

function Target({ cfg, change, unit, advanced, routine, name }: ConfigProps) {
  const mode = modeOf(cfg);
  const policy = policyFor(cfg, routine);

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
      label={name + ", " + label}
      hint={label}
      value={cfg[key] === undefined ? "" : String(cfg[key])}
      set={(text) => change({ ...cfg, [key]: text && text !== "." ? Number(text) : undefined })}
    />
  );

  return (
    <>
      <Row>
        {numbers("sets", "Sets")}
        {mode === "reps"
          ? numbers("reps", cfg.side ? "Total reps" : "Reps")
          : mode === "time"
            ? numbers("sec", "Seconds")
            : numbers("min", "Minutes")}
        {mode === "cardio"
          ? numbers("speed", "km/h")
          : numbers("weight", (cfg.bodyweight ? "Added " : "") + unit)}
      </Row>
      {cfg.side && cfg.reps && mode === "reps" ? (
        <Info>{sideReps(cfg.reps)} reps per side</Info>
      ) : null}
      {!validTarget(cfg) ? (
        <Info>
          Use 1–12 sets and{" "}
          {mode === "reps" ? "1–100 reps" : mode === "time" ? "1–600 seconds" : "1–180 minutes"}.
          Check the other targets in Options.
        </Info>
      ) : null}
      {advanced ? (
        <>
          <Row>
            {(["reps", "time", "cardio"] as const).map((value) => (
              <Button
                key={value}
                grow
                selected={mode === value}
                onPress={() => {
                  if (value !== mode) {
                    change({
                      id: cfg.id,
                      ...defaultConfig(cfg.id, value),
                      mode: value,
                      sets: cfg.sets,
                      sg: cfg.sg,
                    });
                  }
                }}
              >
                {value === "time" ? "Timed" : value === "reps" ? "Reps" : "Cardio"}
              </Button>
            ))}
          </Row>
          {mode !== "cardio" ? (
            <>
              <Info>Progression</Info>
              <Row>
                {(mode === "time"
                  ? (["off", "time"] as const)
                  : (["off", "linear", "double", "greyskull"] as const)
                ).map((value) => (
                  <Button
                    key={value}
                    selected={!cfg.program && policy === value}
                    onPress={() => change({ ...cfg, program: undefined, prog: value })}
                  >
                    {value[0].toUpperCase() + value.slice(1)}
                  </Button>
                ))}
              </Row>
              {mode === "reps" ? (
                <>
                  <Row>
                    {(["531", "block", "triple"] as const).map((program) => (
                      <Button
                        key={program}
                        selected={cfg.program === program}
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
                        selected={cfg.failure === value}
                        onPress={() => change({ ...cfg, failure: value })}
                      >
                        {value === "all" ? "All sets" : value ? "Last set" : "Program default"}
                      </Button>
                    ))}
                  </Row>
                </>
              ) : null}
              <Row>
                {cfg.program || policy !== "off"
                  ? numbers("inc", mode === "time" ? "Add seconds" : "Increment")
                  : null}
                {mode === "reps" &&
                (cfg.program === "triple" ||
                  policy === "double" ||
                  cfg.bodyweight ||
                  cfg.repsMin ||
                  cfg.repsMax) ? (
                  <>
                    {numbers("repsMin", "Minimum reps")}
                    {numbers("repsMax", "Maximum reps")}
                  </>
                ) : null}
              </Row>
              <Row>
                <Button
                  check={!!cfg.bodyweight}
                  onPress={() => change({ ...cfg, bodyweight: !cfg.bodyweight })}
                >
                  Bodyweight
                </Button>
                <Button check={!!cfg.side} onPress={() => change({ ...cfg, side: !cfg.side })}>
                  Per side
                </Button>
              </Row>
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}

interface DraftProps extends ScreenProps {
  initial: Routine;
  days: Weekday[];
  title: string;
  onConfirm: (draft: Routine, days: Weekday[]) => void;
  action: string;
  before?: ReactNode;
  after?: ReactNode;
}

export function RoutineForm(props: DraftProps) {
  const { state, initial, title, action, onConfirm } = props;
  const [draft, set] = useState(initial);
  const [days, repeat] = useState(props.days);
  const [backup, selectBackup] = useState<number | null>(null);
  const [adding, choose] = useState(false);
  const [options, showOptions] = useState<number | null>(null);
  const change = (ex: ExConfig[]) => set({ ...draft, ex });
  const targetsReady = !!draft.ex.length && draft.ex.every(validTarget);
  const valid = !!draft.name.trim() && targetsReady;

  if (adding || backup !== null) {
    return (
      <PlanPage key="library" go={props.go}>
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

              if (cfg.id !== id) {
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

            change([
              ...draft.ex,
              { id, ...defaultConfig(id, undefined, barWeightFor(state.unit, state.plates)) },
            ]);
            choose(false);
          }}
        />
      </PlanPage>
    );
  }

  return (
    <PlanPage key="edit" go={props.go}>
      {props.before}
      <Card>
        <Title>{title}</Title>
        <Input
          label="Routine name"
          maxLength={60}
          placeholder="e.g. Friday strength"
          value={draft.name}
          set={(name) => set({ ...draft, name })}
        />
        <Input
          label="Routine notes"
          value={draft.note ?? ""}
          set={(note) => set({ ...draft, note })}
        />
        <Info>{days.length ? "Repeat weekly" : "Repeat weekly · optional"}</Info>
        <DayPicker days={days} change={repeat} />
        {targetsReady ? (
          <Info>
            {draft.ex.length} {draft.ex.length === 1 ? "exercise" : "exercises"} ·{" "}
            {draft.ex.reduce((n, cfg) => n + (cfg.sets ?? 0), 0)} sets · ~
            {estimateSessionMinutes(draft.ex, state.restSec)} min
          </Info>
        ) : null}
      </Card>
      {draft.ex.map((cfg, index) => {
        const expanded = options === index;
        const name = nameOf(cfg.id);
        const previous = draft.ex[index - 1];
        const paired = !!cfg.sg && previous?.sg === cfg.sg;

        return (
          <Card key={cfg.id + "-" + index}>
            <Inline>
              <Column modifiers={[weight(1)]}>
                <Title>
                  {index + 1}. {name}
                </Title>
              </Column>
              <Button plain onPress={() => showOptions(expanded ? null : index)}>
                {expanded ? "Close" : "Options"}
              </Button>
            </Inline>
            {expanded ? (
              <>
                {" "}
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
                          draft.ex.with(index, {
                            ...cfg,
                            backups: cfg.backups?.filter((b) => b !== id),
                          }),
                        )
                      }
                    >
                      {nameOf(id)} ×
                    </Button>
                  ))}
                  <Button onPress={() => selectBackup(index)}>Add backup exercise</Button>
                </Row>
              </>
            ) : null}
            <Target
              cfg={cfg}
              name={name}
              routine={draft}
              unit={state.unit}
              advanced={expanded}
              change={(next) => change(draft.ex.with(index, next))}
            />
            {paired ? <Info>Superset with {nameOf(previous.id)}</Info> : null}
            {expanded ? (
              <Row>
                {index > 0 ? (
                  <>
                    <Button
                      onPress={() => {
                        change(draft.ex.with(index - 1, cfg).with(index, previous));
                        showOptions(index - 1);
                      }}
                    >
                      Move up
                    </Button>
                    <Button selected={paired} onPress={() => change(togglePair(draft.ex, index))}>
                      {paired ? "Unpair from previous" : "Pair with previous"}
                    </Button>
                  </>
                ) : null}
                <Button
                  plain
                  danger
                  onPress={() => {
                    change(draft.ex.filter((_, i) => i !== index));
                    showOptions(null);
                  }}
                >
                  Remove
                </Button>
              </Row>
            ) : null}
          </Card>
        );
      })}
      {targetsReady && !draft.name.trim() ? <Info>Add a routine name to save.</Info> : null}
      <Row>
        <Button icon="add" grow primary={!draft.ex.length} onPress={() => choose(true)}>
          Add exercise
        </Button>
        <Button
          grow
          primary={!!draft.ex.length}
          disabled={!valid}
          onPress={() => onConfirm(draft, days)}
        >
          {action}
        </Button>
      </Row>
      {props.after}
    </PlanPage>
  );
}

export function Editor(props: EditorProps) {
  const { state, routine, copy, workout, save } = props;
  const [original] = useState(routine);
  const [confirm, ask] = useState(false);

  const [initial] = useState<Routine>(() => {
    if (workout) {
      return copyRoutine(liftingRoutine(getSnapshot().state, workout, state.unit));
    }

    return copy
      ? copyRoutine(copy)
      : (routine ?? { id: uid(), name: "", emoji: "barbell", ex: [] });
  });

  const [originalDays] = useState(() => routineDays(state, initial.id));

  return (
    <RoutineForm
      {...props}
      before={
        workout || copy ? (
          <Info>You’re editing a copy. Your original workout stays the same.</Info>
        ) : null
      }
      initial={initial}
      title={original ? "Edit routine" : "New routine"}
      days={originalDays}
      action="Save routine"
      onConfirm={(draft, days) =>
        save((d) => saveRoutine(d, draft, days, original, originalDays), "plan")
      }
      after={
        original ? (
          <Button
            danger
            plain
            onPress={() => (confirm ? save((d) => removeRoutine(d, original), "plan") : ask(true))}
          >
            {confirm ? "Confirm removal from schedule" : "Delete routine"}
          </Button>
        ) : null
      }
    />
  );
}

export function Templates({ save, state, go }: ScreenProps) {
  const [weights, setWeights] = useState(() => suggestedStartingWeights("new", state.unit));

  return (
    <>
      <Card>
        <Title>StrongLifts 5×5</Title>
        <Info>
          Train alternates A and B after each workout. Start there for automatic increases and
          deloads.
        </Info>
        <Button primary onPress={() => go("train")}>
          Open in Train
        </Button>
        <Row>
          <Button grow onPress={() => go("customize/A")}>
            Customize A
          </Button>
          <Button grow onPress={() => go("customize/B")}>
            Customize B
          </Button>
        </Row>
      </Card>
      <Card>
        <Title>Fixed 5×5 schedule</Title>
        <Info>
          Add A on Monday and Friday and B on Wednesday. Choose starting loads in {state.unit}.
          Existing sessions stay on the schedule.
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
          primary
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
      {CURATED.filter((plan) => plan.key !== "linear-5x5").map((plan) => (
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
              selected={equipment.includes(item)}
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
                selected={id === row.planned?.id}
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
        primary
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
