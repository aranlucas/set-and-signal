import { changes } from "@/domain/training/review";
import { substitute, gymExercise } from "@/domain/training/programs";
import { ShareWorkout } from "./extras";
import { useEffect, useState } from "react";
import { Column, LinearProgressIndicator, Text } from "../components/compose";
import { fillMaxWidth } from "../components/layout";
import { estimateSessionMinutes } from "@/domain/training/session-planner";
import { QuickLog } from "../components/quick-log";
import { count as plural, formatWeight } from "../domain/format";
import { useAppState } from "../data/store";
import { defaultConfig, isBw, setLabel, sideReps } from "@/domain/training/history";
import type { ExConfig, LoggedSet, Workout, WorkoutEntry } from "@/shared/lib/types";
import {
  Button,
  Row,
  Info,
  Title,
  Card,
  Input,
  useColors,
  PlanPage,
  Inline,
  type ScreenProps,
} from "./ui";
import { nameOf, startEntry, startRoutine, finishRoutine, recordRoutineSet } from "./model";
import { Library } from "./routines";
import { supersetLabels } from "./routine-draft";

function Rest({ until, stop }: RestProps) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      const time = Date.now();
      tick(time);
    }, 1000);

    return () => clearInterval(timer);
  }, [until]);

  return (
    <Button onPress={stop}>
      {now >= until
        ? "Ready for next set · +" +
          Math.floor((now - until) / 60000) +
          ":" +
          String(Math.floor((now - until) / 1000) % 60).padStart(2, "0")
        : "Rest · " + Math.ceil((until - now) / 1000) + "s · Skip"}
    </Button>
  );
}

function SetFields({ set, target, first, label, unit, update, effort }: SetProps) {
  function field(
    key: "left" | "right" | "w" | "r" | "min" | "sec" | "speed" | "rir" | "rpe",
    title: string,
    value?: number,
  ) {
    return (
      <Input
        number
        hideLabel={!first}
        label={label + ", " + title}
        hint={title}
        value={value === undefined ? "" : String(value)}
        set={(text) => {
          const n = Number(text.replace(",", "."));

          if ((key === "left" || key === "right") && "r" in set && set.left !== undefined) {
            if (Number.isInteger(n) && n >= 0 && n <= 1000) {
              update({
                ...set,
                left: key === "left" ? n : set.left,
                r: key === "left" ? n + set.r - set.left : n + set.left,
              });
            }

            return;
          }

          if (Number.isFinite(n) && n >= 0 && n <= 10000) {
            update({ ...set, [key]: key === "rpe" || key === "rir" ? Math.min(n, 10) : n });
          }
        }}
      />
    );
  }

  return (
    <Row alignBottom>
      {"w" in set
        ? field("w", (isBw(target) ? "Added weight (" : "Total weight (") + unit + ")", set.w)
        : null}
      {"r" in set ? (
        set.left !== undefined ? (
          <>
            {field("left", "Left", set.left)}
            {field("right", "Right", set.r - set.left)}
          </>
        ) : (
          field("r", set.amrap ? "Reps · AMRAP" : "Reps", set.r)
        )
      ) : "sec" in set ? (
        field("sec", "Seconds", set.sec)
      ) : (
        <>
          {field("min", "Minutes", set.min)}
          {field("speed", "km/h", set.speed)}
        </>
      )}
      {"r" in set && effort && effort !== "none"
        ? field(effort, effort.toUpperCase(), set[effort])
        : null}
      <Button
        label={label + ", Done"}
        check={set.done}
        primary={set.done}
        onPress={() => update({ ...set, done: !set.done })}
      >
        {set.done ? "✓" : "Done"}
      </Button>
    </Row>
  );
}

function previewEntry(...args: Parameters<typeof startEntry>) {
  try {
    return startEntry(...args);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Check exercise targets before starting.",
    };
  }
}

export function Recorder(props: ScreenProps & SessionProps) {
  const { state, go, save, saveActive, id } = props;
  const c = useColors();
  const [adding, choose] = useState(false);
  const [keep, select] = useState<string[]>([]);
  const [confirm, ask] = useState("");
  const [quick, setQuick] = useState(false);
  const active = state.active;
  const lifting = useAppState((s) => !!s.active);

  if (!active) {
    const routine = state.routines.find((r) => r.id === id);

    if (lifting) {
      return (
        <PlanPage go={go}>
          <Card>
            <Title>5×5 in progress</Title>
            <Info>Finish or discard that workout before starting another.</Info>
            <Button primary onPress={() => go("train")}>
              Resume 5×5
            </Button>
          </Card>
        </PlanPage>
      );
    }

    if (routine) {
      const groups = supersetLabels(routine.ex);

      return (
        <PlanPage go={go}>
          <Card>
            <Title>{routine.name}</Title>
            <Info>
              {plural(routine.ex.length, "exercise")} · ~
              {estimateSessionMinutes(routine.ex, state.restSec)} min
            </Info>
            {routine.note ? <Info>{routine.note}</Info> : null}
            {routine.ex.map((original, i) => {
              const e = gymExercise(state, original);
              const prescription = previewEntry(state, e, routine);

              if ("error" in prescription) {
                return <Info key={i}>{prescription.error}</Info>;
              }

              const actual = prescription.sets[0];

              return (
                <Column key={i} verticalArrangement={{ spacedBy: 4 }}>
                  {groups.has(i) ? <Info>{groups.get(i)}</Info> : null}
                  <Text color={c.onSurface} style={{ fontSize: 16, fontWeight: "600" }}>
                    {e.id !== original.id ? nameOf(original.id) + " → " : ""}
                    {nameOf(e.id)}
                  </Text>
                  <Info>
                    {plural(prescription.sets.length, "set")} ·{" "}
                    {setDescription(actual, state.unit, e)}
                  </Info>
                </Column>
              );
            })}
            <Button
              primary
              icon="play"
              onPress={() => save((d) => startRoutine(d, routine), "workout")}
            >
              Save &amp; start workout
            </Button>
            <Button plain onPress={() => go("plan/r/" + routine.id)}>
              Edit routine
            </Button>
          </Card>
        </PlanPage>
      );
    }

    return (
      <PlanPage go={go}>
        <Card>
          <Title>Start a workout</Title>
          {state.routines.map((r) => (
            <Button key={r.id} onPress={() => go("workout/" + r.id)}>
              {r.name}
            </Button>
          ))}
          <Button onPress={() => save((d) => startRoutine(d, null))}>Freestyle</Button>
        </Card>
      </PlanPage>
    );
  }

  if (adding) {
    return (
      <PlanPage go={go} key="library">
        <Button onPress={() => choose(false)}>Return to workout</Button>
        <Library
          {...props}
          pick={(key) => {
            saveActive({
              ...active,
              entries: [
                ...active.entries,
                startEntry(state, { id: key, ...defaultConfig(key) }, null),
              ],
            });
            choose(false);
          }}
        />
      </PlanPage>
    );
  }

  const total = active.entries.reduce((n, e) => n + e.sets.length, 0);
  const logged = active.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const groups = supersetLabels(active.entries);

  const replaceSets = (index: number, sets: LoggedSet[]) => {
    const entries = active.entries.with(index, { ...active.entries[index], sets });
    saveActive({ ...active, entries });
  };

  const update = (i: number, j: number, next: LoggedSet) => {
    saveActive(recordRoutineSet(active, i, j, next, state.restSec));
  };

  return (
    <PlanPage go={go} key="log">
      <Card>
        <Title>{active.name}</Title>
        {active.original?.note ? <Info>{active.original.note}</Info> : null}
        <Inline between>
          <Info>
            {logged} / {total} sets logged
          </Info>
          <Button plain onPress={() => setQuick(!quick)}>
            {quick ? "Detailed view" : "Quick log"}
          </Button>
        </Inline>
        {total ? (
          <LinearProgressIndicator progress={logged / total} modifiers={[fillMaxWidth()]} />
        ) : null}
        {active.restUntil ? (
          <Rest
            key={active.restUntil}
            until={active.restUntil}
            stop={() => saveActive({ ...active, restUntil: 0 })}
          />
        ) : null}
      </Card>
      {quick ? (
        <QuickLog
          exercises={active.entries.map((entry, i) => ({
            name: nameOf(entry.id),
            group: groups.get(i),
            target: setDescription(
              entry.sets.find((s) => !s.done) ?? entry.sets[0],
              state.unit,
              entry.target,
            ),
            sets: entry.sets.map((set) => ({
              label: setDescription(set, state.unit, entry.target),
              done: set.done,
            })),
            onPress: (j) => update(i, j, { ...entry.sets[j], done: !entry.sets[j].done }),
          }))}
        />
      ) : (
        active.entries.map((entry, i) => (
          <Card key={i}>
            {groups.has(i) ? <Info>{groups.get(i)}</Info> : null}
            <Title>{nameOf(entry.id)}</Title>
            {entry.target.cue ? <Info>{entry.target.cue}</Info> : null}
            {entry.explanation ? <Info>{entry.explanation}</Info> : null}
            {!entry.sets.some((s) => s.done) ? (
              <Row>
                {entry.target.backups?.map((backupId) => (
                  <Button
                    key={backupId}
                    onPress={() =>
                      save((d) => {
                        if (d.active) {
                          d.active.entries[i] = {
                            ...startEntry(d, substitute(entry.target, backupId), null),
                            slot: entry.slot,
                          };
                        }
                      })
                    }
                  >
                    Swap to {nameOf(backupId)}
                  </Button>
                ))}
                <Button
                  onPress={() =>
                    save((d) => {
                      d.active?.entries.splice(i, 1);
                    })
                  }
                >
                  Skip exercise
                </Button>
              </Row>
            ) : null}
            {entry.sets.map((set, j) => (
              <SetFields
                key={j}
                set={set}
                first={!j}
                target={entry.target}
                unit={state.unit}
                effort={state.effort}
                label={nameOf(entry.id) + ", Sets " + (j + 1)}
                update={(next) => update(i, j, next)}
              />
            ))}
            <Row>
              <Button
                plain
                icon="add"
                onPress={() => {
                  const last = entry.sets.at(-1);

                  if (last) {
                    replaceSets(i, [...entry.sets, { ...last, done: false }]);
                  }
                }}
              >
                Add set
              </Button>
              <Button
                plain
                disabled={entry.sets.length < 2 || entry.sets.at(-1)?.done}
                onPress={() => replaceSets(i, entry.sets.slice(0, -1))}
              >
                Remove last set
              </Button>
            </Row>
          </Card>
        ))
      )}
      <Button icon="add" onPress={() => choose(true)}>
        Add exercise
      </Button>
      <Card>
        <Input
          label="Workout notes"
          value={active.note ?? ""}
          set={(note) => saveActive({ ...active, note })}
          multi
        />
        {confirm === "finish" && changes(state).length ? (
          <>
            <Title>Update {active.name}?</Title>
            <Info>
              Select changes to keep for next time. Leave unchecked for this workout only.
            </Info>
            {changes(state).map((change) => (
              <Button
                key={change.key}
                check={keep.includes(change.key)}
                selected={keep.includes(change.key)}
                onPress={() =>
                  select(
                    keep.includes(change.key)
                      ? keep.filter((k) => k !== change.key)
                      : [...keep, change.key],
                  )
                }
              >
                {change.label}
              </Button>
            ))}
          </>
        ) : null}
        {confirm ? (
          <>
            <Info>
              {confirm === "finish"
                ? "Save " + plural(logged, "completed set") + " to history?"
                : "Discard all logged sets and notes?"}
            </Info>
            <Row>
              <Button
                grow
                onPress={() => {
                  ask("");
                  select([]);
                }}
              >
                Cancel
              </Button>
              <Button
                grow
                primary={confirm === "finish"}
                danger={confirm === "discard"}
                onPress={() =>
                  confirm === "finish"
                    ? save(
                        (d) => finishRoutine(d, active.note ?? "", keep),
                        "complete/" + active.id,
                      )
                    : save((d) => {
                        d.active = null;
                      }, "plan")
                }
              >
                {confirm === "finish" ? "Finish workout" : "Discard workout"}
              </Button>
            </Row>
          </>
        ) : (
          <Row>
            <Button grow primary disabled={!logged} onPress={() => ask("finish")}>
              Finish
            </Button>
            <Button plain danger onPress={() => ask("discard")}>
              Discard
            </Button>
          </Row>
        )}
      </Card>
    </PlanPage>
  );
}

function setDescription(set: LoggedSet | undefined, unit: string, target: ExConfig) {
  if (!set) {
    return "";
  }

  if ("min" in set) {
    return set.min + " min · " + set.speed + " km/h";
  }

  const load = set.w ? (isBw(target) ? "+" : "") + set.w + " " + unit + " × " : "";
  const split = target.side && "r" in set ? " · " + sideReps(set.r) + "/side" : "";

  return load + ("r" in set ? set.r + " reps" + split : set.sec + " sec");
}

function completedSets(entry: WorkoutEntry) {
  return entry.sets
    .filter((s) => s.done)
    .map((s) => setLabel(entry.id, s, entry.target))
    .join(" · ");
}

const count = (w: Workout) => w.entries.flatMap((e) => e.sets).filter((s) => s.done).length;

export function Complete({ state, go, id }: ScreenProps & SessionProps) {
  const w = state.workouts.findLast((item) => item.id === id);
  const minutes = w ? Math.round((w.end - w.start) / 60000) : 0;

  return (
    <Card>
      <Title>Workout complete!</Title>
      {w ? (
        <>
          <Info>{w.name}</Info>
          <Title>
            {[
              plural(count(w), "set"),
              w.vol > 0 && formatWeight(w.vol) + " " + state.unit + " lifted",
              minutes > 0 && minutes + " min",
            ]
              .filter(Boolean)
              .join(" · ")}
          </Title>
          {w.entries.map((e, i) => (
            <Column key={i} verticalArrangement={{ spacedBy: 4 }}>
              <Info>{e.muscleSnapshot?.n ?? nameOf(e.id)}</Info>
              <Info>{completedSets(e)}</Info>
            </Column>
          ))}
        </>
      ) : null}
      <Button primary onPress={() => go("train")}>
        Back to Train
      </Button>
      <Button onPress={() => go("history")}>View history</Button>
    </Card>
  );
}

export function Log({ state, go, save, id, fail }: ScreenProps & SessionProps) {
  const [confirm, ask] = useState(false);
  const [limit, more] = useState(30);
  const w = state.workouts.find((item) => item.id === id);

  if (w) {
    return (
      <>
        <Card>
          <Title>{w.name}</Title>
          <Info>
            {w.d} · {w.vol} {state.unit} · {w.note}
          </Info>
        </Card>
        {w.entries.map((e, i) => (
          <Card key={i}>
            <Title>{e.muscleSnapshot?.n ?? nameOf(e.id)}</Title>
            <Info>{completedSets(e)}</Info>
          </Card>
        ))}
        <ShareWorkout w={w} unit={state.unit} fail={fail} />
        <Button onPress={() => go("history")}>All workouts</Button>
        <Button
          danger
          onPress={() =>
            confirm
              ? save((d) => {
                  d.workouts = d.workouts.filter((item) => item.id !== id);
                }, "history")
              : ask(true)
          }
        >
          {confirm ? "Confirm delete" : "Delete workout"}
        </Button>
      </>
    );
  }

  return (
    <Card>
      <Title>Workout history</Title>
      <Info>{state.workouts.length} saved</Info>
      {state.workouts
        .slice(-limit)
        .toReversed()
        .map((item) => (
          <Button key={item.id} onPress={() => go("history/" + item.id)}>
            {item.name} · {item.d} · {plural(count(item), "set")}
          </Button>
        ))}
      {state.workouts.length > limit ? (
        <Button onPress={() => more(limit + 30)}>Load more workouts</Button>
      ) : null}
    </Card>
  );
}

interface RestProps {
  until: number;
  stop: () => void;
}

interface SessionProps {
  id?: string;
}

interface SetProps {
  target: ExConfig;
  first: boolean;
  effort?: "rir" | "rpe" | "none" | null;
  set: LoggedSet;
  label: string;
  unit: string;
  update: (next: LoggedSet) => void;
}
