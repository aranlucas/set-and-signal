import { useEffect, useState } from "react";
import { HealthImport, PhotoLog } from "./extras";
import { View } from "react-native";
import { z } from "zod";
import { todayISO, weekdayOf } from "@/shared/lib/format";
import { effectiveSessions } from "@/domain/training/schedule";
import { buildTimeline, timelineDates, shiftDate } from "@/features/recovery/timeline";
import { demoRecovery } from "@/features/recovery/demoRecovery";
import { cloudApi, useCloudUser } from "../data/cloud";
import { demo } from "./platform";
import { Card, Title, Button, Row, Input, Info, numeric, fmt, type ScreenProps } from "./ui";

export function Calendar({ state, save, date }: ScreenProps & DateProps) {
  const [day, set] = useState(date ?? todayISO());
  const [weekly, repeat] = useState(true);
  const [time, start] = useState("");
  const [label, name] = useState("");
  const weekday = weekdayOf(new Date(day + "T12:00:00"));
  const sessions = weekly ? (state.week[weekday] ?? []) : effectiveSessions(state, day);

  const title = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
    weekday
  ];

  function update(next: typeof sessions) {
    save((d) => {
      if (weekly) {
        d.week[weekday] = next;
      } else {
        d.dayPlan[day] = next.length ? { sessions: next } : { rest: true };
      }
    });
  }

  return (
    <>
      <Card>
        <Title>Training schedule</Title>
        <Row>
          <Button onPress={() => set(shiftDate(day, -7))}>Previous week</Button>
          <Button onPress={() => set(todayISO())}>Today</Button>
          <Button onPress={() => set(shiftDate(day, 7))}>Next week</Button>
        </Row>
        {Array.from({ length: 7 }, (_, i) => shiftDate(day, i - ((weekday + 6) % 7))).map((iso) => (
          <Button active={iso === day} key={iso} onPress={() => set(iso)}>
            {iso} ·{" "}
            {effectiveSessions(state, iso)
              .map((s) => state.routines.find((r) => r.id === s.routineId)?.name)
              .join(", ") || "Rest"}
          </Button>
        ))}
      </Card>
      <Card>
        <Title>
          {title} · {day}
        </Title>
        <Row>
          <Button active={weekly} onPress={() => repeat(true)}>
            Every {title}
          </Button>
          <Button active={!weekly} onPress={() => repeat(false)}>
            This date only
          </Button>
        </Row>
        {sessions.map((s, i) => (
          <Button key={i} danger onPress={() => update(sessions.filter((_, j) => i !== j))}>
            Remove {s.start} {state.routines.find((r) => r.id === s.routineId)?.name} {s.label}
          </Button>
        ))}
        <Row>
          <Button onPress={() => update([])}>Rest day</Button>
          {!weekly ? (
            <Button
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
        <Input label="Start time (HH:MM, optional)" value={time} set={start} />
        <Input label="Session label" value={label} set={name} />
        {state.routines.map((r) => (
          <Button
            key={r.id}
            disabled={!!time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)}
            onPress={() =>
              update([
                ...sessions,
                { routineId: r.id, start: time || undefined, label: label || undefined },
              ])
            }
          >
            Schedule {r.name}
          </Button>
        ))}
      </Card>
    </>
  );
}

export function Body({ state, save, fail }: ScreenProps) {
  const last = state.bodyweight.at(-1)?.w ?? (state.unit === "kg" ? 70 : 155);
  const [w, set] = useState(String(last));
  const [goal, target] = useState(state.targetW === null ? "" : String(state.targetW));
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
          active
          onPress={() =>
            save((d) => {
              d.bodyweight.push({ d: todayISO(), w: numeric(w, 1), t: Date.now() });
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
            <View key={i} testID={i === 0 ? "latest-weight" : undefined}>
              <Info>
                {entry.w} {state.unit} · {entry.d}
              </Info>
            </View>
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
      <View accessibilityLabel="Choose a day">
        <Row>
          {days.map((day) => (
            <Button
              key={day.date}
              active={day.date === selected}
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
      </View>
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
