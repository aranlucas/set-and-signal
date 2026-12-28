import { useEffect, useState } from "react";
import { defaultConfig } from "@/domain/training/history";
import type { LoggedSet, Workout } from "@/shared/lib/types";
import { Button, Row, Info, Title, Card, Input, type ScreenProps } from "./ui";
import { nameOf, startEntry, startRoutine, finishRoutine } from "./model";
import { changes } from "@/domain/training/review";
import { substitute, currentGym, gymExercise } from "@/domain/training/programs";
import { ShareWorkout } from "./extras";
import { Library } from "./routines";

function Rest({ until, stop }: RestProps) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);

    return () => clearInterval(timer);
  }, []);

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

function SetFields({ set, label, unit, update, effort }: SetProps) {
  function field(
    key: "left" | "right" | "w" | "r" | "min" | "sec" | "speed" | "rir" | "rpe",
    title: string,
    value?: number,
  ) {
    return (
      <Input
        number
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
    <Row>
      {"w" in set ? field("w", "Total weight (" + unit + ")", set.w) : null}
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
        active={set.done}
        onPress={() => update({ ...set, done: !set.done })}
      >
        {set.done ? "✓ Done" : "Done"}
      </Button>
    </Row>
  );
}

export function Recorder(props: ScreenProps & SessionProps) {
  const { state, go, save, id } = props;
  const [adding, choose] = useState(false);
  const [confirm, ask] = useState("");
  const [note, edit] = useState("");
  const [keep, select] = useState<string[]>([]);
  const until = state.active?.restUntil;

  const rest = (value: number) =>
    save((d) => {
      if (d.active) {
        d.active.restUntil = value;
      }
    });

  const active = state.active;

  if (!active) {
    const routine = state.routines.find((r) => r.id === id);

    if (routine) {
      return (
        <Card>
          <Title>{routine.name}</Title>
          {routine.note ? <Info>{routine.note}</Info> : null}
          {currentGym(state) ? <Info>Training at {currentGym(state)?.name}</Info> : null}
          {routine.ex.map((e, i) => (
            <Info key={i}>
              {e.sets} × {nameOf(e.id)}
              {gymExercise(state, e).id !== e.id ? " → " + nameOf(gymExercise(state, e).id) : ""}
            </Info>
          ))}
          <Button active onPress={() => save((d) => startRoutine(d, routine), "workout")}>
            Save &amp; start workout
          </Button>
        </Card>
      );
    }

    return (
      <Card>
        <Title>Start a workout</Title>
        {state.routines.map((r) => (
          <Button key={r.id} onPress={() => go("workout/" + r.id)}>
            {r.name}
          </Button>
        ))}
        <Button onPress={() => save((d) => startRoutine(d, null))}>Freestyle</Button>
      </Card>
    );
  }

  if (adding) {
    return (
      <>
        <Button onPress={() => choose(false)}>Return to workout</Button>
        <Library
          {...props}
          pick={(key) => {
            save((d) =>
              d.active?.entries.push(startEntry(d, { id: key, ...defaultConfig(key) }, null)),
            );
            choose(false);
          }}
        />
      </>
    );
  }

  return (
    <>
      <Card>
        <Title>{active.name}</Title>
        {active.original?.note ? <Info>{active.original.note}</Info> : null}
        <Info>
          {active.entries.flatMap((e) => e.sets).filter((s) => s.done).length} sets logged
        </Info>
        {until ? <Rest key={until} until={until} stop={() => rest(0)} /> : null}
      </Card>
      {active.entries.map((entry, i) => (
        <Card key={i}>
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
              unit={state.unit}
              effort={state.effort}
              label={nameOf(entry.id) + ", Sets " + (j + 1)}
              update={(next) => {
                save((d) => {
                  const e = d.active?.entries[i];

                  if (e) {
                    if (set.done === next.done) {
                      e.edited = true;
                    }

                    e.sets[j] = next;

                    if (!set.done && next.done && d.restSec && d.active) {
                      d.active.restUntil = Date.now() + d.restSec * 1000;
                    }
                  }
                });
              }}
            />
          ))}
          <Row>
            <Button
              onPress={() =>
                save((d) => {
                  const e = d.active?.entries[i];
                  const last = e?.sets.at(-1);

                  if (last) {
                    e?.sets.push({ ...last, done: false });
                  }
                })
              }
            >
              Add set
            </Button>
            <Button
              disabled={entry.sets.length < 2 || entry.sets.at(-1)?.done}
              onPress={() => save((d) => d.active?.entries[i].sets.pop())}
            >
              Remove last set
            </Button>
          </Row>
        </Card>
      ))}
      <Button onPress={() => choose(true)}>Add exercise</Button>
      <Card>
        <Input label="Workout notes" value={note} set={edit} multi />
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
                active={keep.includes(change.key)}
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
          <Row>
            <Button
              onPress={() => {
                ask("");
                select([]);
              }}
            >
              Cancel
            </Button>
            <Button
              active
              onPress={() =>
                confirm === "finish"
                  ? save((d) => finishRoutine(d, note, keep), "complete")
                  : save((d) => {
                      d.active = null;
                    }, "plan")
              }
            >
              {confirm === "finish" ? "Finish workout" : "Discard workout"}
            </Button>
          </Row>
        ) : (
          <Row>
            <Button active onPress={() => ask("finish")}>
              Finish
            </Button>
            <Button danger onPress={() => ask("discard")}>
              Discard
            </Button>
          </Row>
        )}
      </Card>
    </>
  );
}

const describe = (s: LoggedSet) =>
  "r" in s
    ? s.w +
      "×" +
      (s.left === undefined ? s.r : s.left + "L/" + (s.r - s.left) + "R") +
      (s.amrap ? "+" : "")
    : "sec" in s
      ? s.sec + "s"
      : s.min + " min";

const count = (w: Workout) => w.entries.flatMap((e) => e.sets).filter((s) => s.done).length;

export function Log({ state, go, save, id, fail }: ScreenProps & SessionProps) {
  const [confirm, ask] = useState(false);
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
            <Title>{nameOf(e.id)}</Title>
            <Info>{e.sets.flatMap((s) => (s.done ? [describe(s)] : [])).join(" · ")}</Info>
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
        .slice()
        .toReversed()
        .map((item) => (
          <Button key={item.id} onPress={() => go("history/" + item.id)}>
            {item.name} · {item.d} · {count(item)} sets
          </Button>
        ))}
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
  effort?: "rir" | "rpe" | "none" | null;
  set: LoggedSet;
  label: string;
  unit: string;
  update: (next: LoggedSet) => void;
}
