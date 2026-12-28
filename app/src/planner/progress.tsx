import { useEffect, useState } from "react";
import { HealthImport, PhotoLog } from "./extras";
import { Column, Row as Line, Text } from "../components/compose";
import {
  background,
  defaultMinSize,
  fillMaxWidth,
  padding,
  selectable,
  semantics,
  testID,
  weight,
} from "../components/layout";
import { roundedClip } from "../components/modifiers";
import { z } from "zod";
import { todayISO, weekdayOf } from "@/shared/lib/format";
import { DAY_NAMES, WEEK, isLiftingRoutine } from "./routine-draft";
import { workoutDate } from "../domain/format";
import { effectiveSessions, isLiftingDay } from "@/domain/training/schedule";
import { buildTimeline, timelineDates, shiftDate } from "@/features/recovery/timeline";
import { demoRecovery } from "@/features/recovery/demoRecovery";
import { cloudApi, useCloudUser } from "../data/cloud";
import { demo } from "./platform";
import {
  Card,
  Title,
  Button,
  DayPicker,
  Row,
  Input,
  Info,
  numeric,
  fmt,
  useColors,
  Inline,
  type ScreenProps,
} from "./ui";

export function Calendar({ state, save, date, go }: ScreenProps & DateProps) {
  const c = useColors();
  const [day, set] = useState(date ?? todayISO());
  const [weekly, repeat] = useState(!date);
  const [time, start] = useState("");
  const [label, name] = useState("");
  const [options, show] = useState(false);
  const selected = new Date(day + "T12:00:00");
  const weekday = weekdayOf(selected);
  const sessions = weekly ? (state.week[weekday] ?? []) : effectiveSessions(state, day);
  const title = DAY_NAMES[weekday];
  const monday = shiftDate(day, -((weekday + 6) % 7));
  const custom = state.routines.filter((item) => !isLiftingRoutine(item));
  const validTime = !time || /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

  function update(next: typeof sessions) {
    save((d) => {
      if (weekly) {
        d.week[weekday] = next;
      } else {
        d.dayPlan[day] = { sessions: next };
      }
    });
  }

  return (
    <>
      <Card>
        <Title>Training schedule</Title>
        <Inline between>
          <Button plain label="Previous week" onPress={() => set(shiftDate(day, -7))}>
            ‹ Prev
          </Button>
          <Button plain onPress={() => set(todayISO())}>
            Today
          </Button>
          <Button plain label="Next week" onPress={() => set(shiftDate(day, 7))}>
            Next ›
          </Button>
        </Inline>
        <Line modifiers={[fillMaxWidth()]} horizontalArrangement={{ spacedBy: 4 }}>
          {WEEK.map((key, i) => {
            const iso = shiftDate(monday, i);
            const current = iso === day;
            const planned = isLiftingDay(state, iso) || !!effectiveSessions(state, iso).length;
            const ink = current ? c.onPrimary : planned ? c.onPrimaryContainer : c.onSurfaceVariant;

            return (
              <Column
                key={iso}
                horizontalAlignment="center"
                verticalArrangement={{ spacedBy: 5 }}
                modifiers={[
                  weight(1),
                  defaultMinSize({ minHeight: 56 }),
                  roundedClip(11),
                  semantics({
                    contentDescription:
                      DAY_NAMES[key] + ", " + iso + (planned ? ", training" : ", rest"),
                  }),
                  selectable(current, () => set(iso)),
                  background(current ? c.primary : planned ? c.primaryContainer : c.background),
                  padding(0, 8, 0, 8),
                ]}
              >
                <Text color={ink} style={{ fontSize: 12 }}>
                  {DAY_NAMES[key].slice(0, 2)}
                </Text>
                <Text color={ink} style={{ fontSize: 17, fontWeight: "600" }}>
                  {Number(iso.slice(-2))}
                </Text>
              </Column>
            );
          })}
        </Line>
        <Info>
          {workoutDate(+selected)} · {selected.getFullYear()}
        </Info>
      </Card>
      <Card>
        <Title>StrongLifts 5×5</Title>
        <Info>Pick weekly training days. Workout A and B alternate when you finish a session.</Info>
        <DayPicker
          days={state.fivefoldDays ?? []}
          change={(days) =>
            save((d) => {
              d.fivefoldDays = WEEK.filter((key) => days.includes(key));
            })
          }
        />
      </Card>
      <Card>
        <Title>Custom sessions</Title>
        <Row>
          <Button grow selected={weekly} onPress={() => repeat(true)}>
            Every {title}
          </Button>
          <Button grow selected={!weekly} onPress={() => repeat(false)}>
            This date only
          </Button>
        </Row>
        {state.dayPlan[day] ? (
          <Info>
            {state.dayPlan[day].rest ? "Rest day" : "Custom schedule"} on {day}.{" "}
            {weekly ? "Weekly changes won’t affect this date." : ""}
          </Info>
        ) : null}
        {sessions.map((s, i) => {
          const text = [s.start, state.routines.find((r) => r.id === s.routineId)?.name, s.label]
            .filter(Boolean)
            .join(" · ");

          return (
            <Inline key={i}>
              <Column modifiers={[weight(1)]}>
                <Info>{text}</Info>
              </Column>
              <Button
                plain
                danger
                label={"Remove " + text}
                onPress={() => update(sessions.filter((_, j) => i !== j))}
              >
                Remove
              </Button>
            </Inline>
          );
        })}
        {!weekly ? (
          <Row>
            <Button
              disabled={state.dayPlan[day]?.rest}
              onPress={() =>
                save((d) => {
                  d.dayPlan[day] = { rest: true };
                })
              }
            >
              Rest day
            </Button>
            {state.dayPlan[day] ? (
              <Button
                plain
                onPress={() =>
                  save((d) => {
                    delete d.dayPlan[day];
                  })
                }
              >
                Reset to weekly plan
              </Button>
            ) : null}
          </Row>
        ) : null}
        {custom.length ? (
          <>
            <Button plain onPress={() => show(!options)}>
              {options ? "Hide time and label" : "Add time or label"}
            </Button>
            {options ? (
              <>
                <Input
                  label="Start time (HH:MM, optional)"
                  placeholder="07:30"
                  maxLength={5}
                  value={time}
                  set={start}
                />
                {!validTime ? <Info>Enter a time like 07:30 or 18:00.</Info> : null}
                <Input label="Session label" maxLength={80} value={label} set={name} />
              </>
            ) : null}
            {custom.map((r) => (
              <Button
                icon="add"
                key={r.id}
                disabled={options && !validTime}
                onPress={() =>
                  update([
                    ...sessions,
                    {
                      routineId: r.id,
                      start: options && time ? time : undefined,
                      label: options && label.trim() ? label.trim() : undefined,
                    },
                  ])
                }
              >
                Schedule {r.name}
              </Button>
            ))}
          </>
        ) : (
          <Info>Create a routine to add more sessions.</Info>
        )}
        <Button icon="add" primary={!custom.length} onPress={() => go("new")}>
          New routine
        </Button>
      </Card>
    </>
  );
}

export function Body({ state, save, fail }: ScreenProps) {
  const last = state.bodyweight.at(-1)?.w ?? (state.unit === "kg" ? 70 : 155);
  const [draft, set] = useState<string | null>(null);
  const [goalDraft, target] = useState<string | null>(null);
  const w = draft ?? String(last);
  const goal = goalDraft ?? (state.targetW === null ? "" : String(state.targetW));
  const [message, show] = useState("");
  const fields = ["arm", "chest", "waist", "hips", "thigh"] as const;
  const [values, measure] = useState({ arm: "", chest: "", waist: "", hips: "", thigh: "" });

  return (
    <>
      <Card>
        <Title>Log body weight</Title>
        <Input label={"Weight in " + state.unit} number value={w} set={set} />
        <Row>
          {[-1, 1].map((dir) => (
            <Button
              key={dir}
              label={(dir === 1 ? "plus" : "minus") + " 0.1 " + state.unit}
              onPress={() => set(fmt(Number(w) + dir * 0.1))}
            >
              {dir === 1 ? "+0.1" : "−0.1"}
            </Button>
          ))}
        </Row>
        <Button
          primary
          onPress={() =>
            save((d) => {
              const day = todayISO();
              const entry = { d: day, w: numeric(w, 1), t: Date.now() };
              const existing = d.bodyweight.findLastIndex((item) => item.d === day);

              if (existing < 0) {
                d.bodyweight.push(entry);
                d.bodyweight.sort((a, b) => a.d.localeCompare(b.d));
              } else {
                d.bodyweight[existing] = entry;
              }

              set(null);
              show("Weight saved");
            })
          }
        >
          Save
        </Button>
        {message ? <Info>{message}</Info> : null}
        <Input label={"Goal (" + state.unit + ")"} value={goal} set={target} number />
        <Button
          onPress={() =>
            save((d) => {
              d.targetW = goal ? numeric(goal, 1) : null;
              target(null);
            })
          }
        >
          Save goal
        </Button>
      </Card>
      <Card>
        <Title>Recent weigh-ins</Title>
        {state.bodyweight
          .slice(-14)
          .toReversed()
          .map((entry, i) => (
            <Column key={i} modifiers={i === 0 ? [testID("latest-weight")] : []}>
              <Info>
                {entry.w} {state.unit} · {entry.d}
              </Info>
            </Column>
          ))}
      </Card>
      <HealthImport save={save} fail={fail} />
      <PhotoLog fail={fail} />
      <Card>
        <Title>Measurements in cm</Title>
        <Row>
          {fields.map((key) => (
            <Input
              key={key}
              label={key}
              value={values[key]}
              number
              set={(text) => measure({ ...values, [key]: text })}
            />
          ))}
        </Row>
        <Button
          disabled={!Object.values(values).some(Boolean)}
          onPress={() =>
            save((d) => {
              const entry = d.measures.find((m) => m.d === todayISO()) ?? { d: todayISO() };

              for (const key of fields) {
                if (values[key]) {
                  entry[key] = numeric(values[key], 1, 500);
                }
              }

              if (!d.measures.includes(entry)) {
                d.measures.push(entry);
              }
            })
          }
        >
          Save measurements
        </Button>
        {state.measures
          .slice(-10)
          .toReversed()
          .map((m) => (
            <Info key={m.d}>
              {m.d} · {fields.flatMap((key) => (m[key] ? [key + " " + m[key]] : [])).join(" · ")}
            </Info>
          ))}
      </Card>
    </>
  );
}

const metric = z.number().nullable();

const recovery = z.object({
  days: z.array(
    z.object({ date: z.string(), sleepSeconds: metric, hrvMs: metric, restingHeartRate: metric }),
  ),
});

export function Recovery({ state, fail }: ScreenProps) {
  const user = useCloudUser();
  const end = todayISO();
  const dates = timelineDates(end);
  const [received, set] = useState(() => (demo ? demoRecovery(dates).days : []));
  const [selected, select] = useState(end);
  useEffect(() => {
    if (!user || demo) {
      return;
    }

    let live = true;
    void cloudApi("/api/garmin/recovery?start=" + shiftDate(end, -27) + "&end=" + end)
      .then((data) => {
        if (live) {
          set(recovery.parse(data).days);
        }

        return null;
      })
      .catch((error) => {
        if (live) {
          fail(error);
        }
      });

    return () => {
      live = false;
    };
  }, [user, end, fail]);
  const days = buildTimeline(dates, state.workouts, received);
  const current = days.find((day) => day.date === selected) ?? days[27];
  const missing = "Not received";

  const sleep = (seconds: number | null) =>
    seconds === null ? missing : fmt(seconds / 3600) + " h";

  return (
    <Card>
      <Title>Recovery timeline</Title>
      <Info>
        {demo ? "Example data. The demo has no Garmin connection." : "Last four weeks · Garmin"}
      </Info>
      <Column modifiers={[semantics({ contentDescription: "Choose a day" })]}>
        <Row>
          {days.map((day) => (
            <Button
              key={day.date}
              selected={day.date === selected}
              label={
                day.date +
                " · " +
                (day.workouts.length ? day.volume + " " + state.unit : "Rest") +
                " · Sleep: " +
                sleep(day.sleepSeconds) +
                " · Overnight HRV: " +
                (day.hrvMs ?? missing)
              }
              onPress={() => select(day.date)}
            >
              {day.date.slice(5)}
              {day.workouts.length ? " •" : ""}
            </Button>
          ))}
        </Row>
      </Column>
      <Title>{selected}</Title>
      <Info>
        {current.workouts.length
          ? current.workouts.map((w) => w.name).join(", ") +
            " · " +
            current.volume +
            " " +
            state.unit
          : "No workout logged"}
      </Info>
      <Info>Sleep</Info>
      <Info>{sleep(current.sleepSeconds)}</Info>
      <Info>Overnight HRV</Info>
      <Info>{current.hrvMs === null ? missing : current.hrvMs + " ms"}</Info>
      <Info>Resting heart rate</Info>
      <Info>{current.restingHeartRate === null ? missing : current.restingHeartRate + " bpm"}</Info>
    </Card>
  );
}

interface DateProps {
  date?: string;
}
