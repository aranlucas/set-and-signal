import { GymPicker } from "./preferences";
import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { Column, Row as Line, Text } from "../components/compose";
import {
  background,
  clickable,
  defaultMinSize,
  fillMaxWidth,
  padding,
  semantics,
  weight,
  width as fixedWidth,
} from "../components/layout";
import { roundedClip } from "../components/modifiers";
import { sessionProgress, effectiveSessions, isLiftingDay } from "@/domain/training/schedule";
import { estimateSessionMinutes } from "@/domain/training/session-planner";
import { isoOf, weekdayOf } from "@/shared/lib/dates";
import type { Routine } from "@/shared/lib/types";
import { WIDE_SCREEN } from "../components/dimensions";
import { useCloudUser } from "../data/cloud";
import { useAppState } from "../data/store";
import { useToday } from "../data/use-today";
import { mondayWeekStart } from "../domain/calendar";
import { count } from "../domain/format";
import { ROUTINE, NAMES } from "../domain/workout";
import { nameOf, startRoutine } from "./model";
import { DAY_NAMES, isLiftingRoutine, routineDays } from "./routine-draft";
import { Button, Card, Info, Row, Rule, Title, Inline, useColors, type ScreenProps } from "./ui";

type OverviewProps = Pick<ScreenProps, "state" | "go">;

interface RoutineProps extends OverviewProps {
  routine: Routine;
}

function SavedRoutine({ routine, state, go }: RoutineProps) {
  const [more, setMore] = useState(false);
  const days = routineDays(state, routine.id);
  const sets = routine.ex.reduce((total, cfg) => total + cfg.sets, 0);

  return (
    <Card>
      <Title>{routine.name}</Title>
      <Info>
        {days.length ? days.map((day) => DAY_NAMES[day].slice(0, 3)).join(", ") + " · " : ""}
        {count(sets, "set")} · ~{estimateSessionMinutes(routine.ex, state.restSec)} min
      </Info>
      <Info>{routine.ex.map((entry) => nameOf(entry.id)).join(" · ")}</Info>
      <Row>
        <Button
          grow
          primary
          icon="play"
          disabled={!!state.active}
          onPress={() => go("workout/" + routine.id)}
        >
          Start
        </Button>
        <Button grow icon="edit" onPress={() => go("plan/r/" + routine.id)}>
          Edit
        </Button>
        <Button plain onPress={() => setMore(!more)}>
          {more ? "Less" : "More"}
        </Button>
      </Row>
      {more ? (
        <Row>
          {!state.hidden?.includes("ai") ? (
            <Button icon="ai" onPress={() => go("ai/" + routine.id)}>
              Coach
            </Button>
          ) : null}
          <Button onPress={() => go("plan/session/" + routine.id)}>Adapt</Button>
          <Button onPress={() => go("copy/" + routine.id)}>Duplicate</Button>
        </Row>
      ) : null}
    </Card>
  );
}

function ThisWeek({ state, go }: OverviewProps) {
  const c = useColors();
  const history = useAppState((s) => s.history);
  const today = useToday(history);
  const monday = mondayWeekStart(today);
  const now = isoOf(today);
  const routines = new Map(state.routines.map((r) => [r.id, r.name]));
  const scheduled = sessionProgress(state, now);

  const sessions = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(day.getDate() + i);
    const date = isoOf(day);

    return { date, day, items: effectiveSessions(state, date), lifting: isLiftingDay(state, date) };
  }).filter((d) => d.items.length || d.lifting);

  return (
    <Card>
      <Inline between>
        <Title>This week</Title>
        <Button plain icon="schedule" onPress={() => go("calendar")}>
          Schedule
        </Button>
      </Inline>
      {sessions.length ? (
        sessions.map(({ date, day, items, lifting }) => {
          const label = DAY_NAMES[weekdayOf(day)];
          const dayLabel = label.slice(0, 3) + " " + day.getDate();
          const edit = () => go("calendar/" + date);
          const editLabel = "Schedule for " + label + ", " + date;

          if (date === now && scheduled.length) {
            return (
              <Column key={date} verticalArrangement={{ spacedBy: 4 }}>
                <Inline between>
                  <Text color={c.primary} style={{ fontSize: 15, fontWeight: "600" }}>
                    Today · {dayLabel}
                  </Text>
                  <Button plain label={editLabel} onPress={edit}>
                    Edit
                  </Button>
                </Inline>
                {lifting ? (
                  <Button icon="play" onPress={() => go("train")}>
                    StrongLifts 5×5
                  </Button>
                ) : null}
                {scheduled.map((session) => {
                  const text = [session.start, session.routine.name, session.label]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <Button
                      key={session.key}
                      label={(session.completed ? "Done" : "Today") + " · " + text}
                      icon={session.completed ? undefined : "play"}
                      disabled={session.completed || !!state.active}
                      onPress={() => go("workout/" + session.routineId)}
                    >
                      {session.completed ? "✓ " + text : text}
                    </Button>
                  );
                })}
              </Column>
            );
          }

          return (
            <Line
              key={date}
              verticalAlignment="center"
              horizontalArrangement={{ spacedBy: 12 }}
              modifiers={[
                fillMaxWidth(),
                defaultMinSize({ minHeight: 44 }),
                roundedClip(10),
                clickable(edit),
                semantics({ contentDescription: editLabel }),
                background(date === now ? c.secondaryContainer : "transparent"),
                padding(10, 6, 10, 6),
              ]}
            >
              <Column modifiers={[fixedWidth(62)]}>
                <Text
                  color={date === now ? c.primary : c.onSurfaceVariant}
                  style={{ fontSize: 14, fontWeight: "600" }}
                >
                  {dayLabel}
                </Text>
              </Column>
              <Column modifiers={[weight(1)]} verticalArrangement={{ spacedBy: 4 }}>
                {lifting ? (
                  <Text color={c.onSurface} style={{ fontSize: 15, fontWeight: "600" }}>
                    StrongLifts 5×5
                  </Text>
                ) : null}
                {items.map((item, i) => (
                  <Text key={i} color={c.onSurface} style={{ fontSize: 15, fontWeight: "600" }}>
                    {[item.start, routines.get(item.routineId), item.label]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                ))}
              </Column>
            </Line>
          );
        })
      ) : (
        <Info>Choose your 5×5 days or schedule a custom routine.</Info>
      )}
    </Card>
  );
}

function PlannerLinks({ go, state }: OverviewProps) {
  const [open, setOpen] = useState(false);
  const user = useCloudUser();

  return (
    <Card>
      <Button onPress={() => go("account")}>Your training account</Button>
      <Button plain onPress={() => setOpen(!open)}>
        {open ? "Hide tools" : "More tools"}
      </Button>
      {open ? (
        <>
          <Rule />
          <Row>
            {[
              ["gyms", "Gyms"],
              ["library", "Exercise library"],
              ["history", "Workout history"],
              ["stats", "Training stats"],
              ["bodyweight", "Body measurements"],
              ["stats/recovery", "Recovery timeline"],
              ["tools", "Tools"],
              ["settings", "Planner settings"],
              ["transfer", "Import & export"],
            ].map(([path, name]) =>
              state.hidden?.includes(path) ? null : (
                <Button grow key={path} onPress={() => go(path)}>
                  {name}
                </Button>
              ),
            )}
          </Row>
        </>
      ) : null}
      {user?.admin ? <Button onPress={() => go("admin")}>Administration</Button> : null}
    </Card>
  );
}

export function Dashboard({ state, go, save }: OverviewProps & Pick<ScreenProps, "save">) {
  const { width, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= WIDE_SCREEN;
  const next = useAppState((s) => s.next);
  const active = useAppState((s) => s.active?.kind);
  const custom = state.routines.filter((r) => !isLiftingRoutine(r));
  const schedule = <ThisWeek state={state} go={go} />;

  const Split = wide ? Line : Column;

  return (
    <>
      <Split
        modifiers={[fillMaxWidth()]}
        horizontalArrangement="spaceBetween"
        verticalArrangement={{ spacedBy: 12 }}
        verticalAlignment="center"
      >
        <Text style={{ typography: "titleLarge", fontSize: wide ? 30 : 26, fontWeight: "700" }}>
          Training plan
        </Text>
        <Column modifiers={wide ? [fixedWidth(340)] : [fillMaxWidth()]}>
          <Row>
            <Button grow primary icon="add" onPress={() => go("new")}>
              New routine
            </Button>
            {!state.hidden?.includes("ai") ? (
              <Button grow icon="ai" onPress={() => go("ai")}>
                Plan with AI
              </Button>
            ) : null}
          </Row>
        </Column>
      </Split>
      <GymPicker state={state} save={save} />
      {state.active ? (
        <Button primary icon="play" onPress={() => go("workout")}>
          Resume {state.active.name}
        </Button>
      ) : null}
      <Split
        modifiers={[fillMaxWidth()]}
        horizontalArrangement={{ spacedBy: 24 }}
        verticalArrangement={{ spacedBy: 14 }}
      >
        <Column
          modifiers={[wide ? weight(3) : fillMaxWidth()]}
          verticalArrangement={{ spacedBy: 14 }}
        >
          <Card>
            <Title>StrongLifts 5×5</Title>
            <Info>
              Workout {active ?? next} ·{" "}
              {ROUTINE[active ?? next].map((lift) => NAMES[lift]).join(" · ")}
            </Info>
            <Row>
              <Button grow icon="play" onPress={() => go("train")}>
                {active ? "Resume 5×5" : "Open in Train"}
              </Button>
              <Button grow plain onPress={() => go("customize/" + next)}>
                Customize {next}
              </Button>
            </Row>
          </Card>
          {!wide ? schedule : null}
          <Inline between>
            <Title>My routines</Title>
            <Button plain onPress={() => go("curated")}>
              Templates
            </Button>
          </Inline>
          {custom.length ? (
            custom.map((routine) => (
              <SavedRoutine key={routine.id} state={state} routine={routine} go={go} />
            ))
          ) : (
            <Info>
              Build a routine from scratch, start with a template or customize a copy of your 5×5.
            </Info>
          )}
          {!state.active && !active ? (
            <Button onPress={() => save((d) => startRoutine(d, null), "workout")}>
              Start freestyle workout
            </Button>
          ) : null}
        </Column>
        <Column
          modifiers={[wide ? weight(2) : fillMaxWidth()]}
          verticalArrangement={{ spacedBy: 14 }}
        >
          {wide ? schedule : null}
          <PlannerLinks state={state} go={go} />
        </Column>
      </Split>
    </>
  );
}
