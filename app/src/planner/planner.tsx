import { useState, useMemo, useCallback } from "react";
import { ScrollView, View, useColorScheme } from "react-native";
import { todayISO } from "@/shared/lib/format";
import { effectiveSessions } from "@/domain/training/schedule";
import { changeProfileUnit } from "@/domain/training/units";
import { useCloud } from "../data/cloud";
import { useAppState } from "../data/store";
import { decode, readProfile, saveProfile } from "./model";
import { Recorder, Log } from "./workout";
import { Calendar, Recovery, Body } from "./progress";
import { Library, Templates, Editor, Adapt } from "./routines";
import { Theme, Card, Info, Title, Button, Row, Input, useColors, type ScreenProps } from "./ui";
import { Modules, Gyms, GymPicker, Lifts } from "./preferences";
import { autoBackup } from "./remote-backup";
import { Admin } from "./admin";
import { Tools, Transfer, Coach } from "./tools";

interface Navigation {
  route: string;
  go: (route: string) => void;
}

function Dashboard(props: ScreenProps) {
  const { state, go } = props;
  const cloud = useCloud();
  const today = effectiveSessions(state, todayISO());

  return (
    <>
      <Card>
        <Title>Training plan</Title>
        <GymPicker {...props} />
        {state.active ? (
          <Button active onPress={() => go("workout")}>
            Resume {state.active.name}
          </Button>
        ) : null}
        {today.map((s, i) => (
          <Button key={i} active onPress={() => go("workout/" + s.routineId)}>
            Today · {s.start} {state.routines.find((r) => r.id === s.routineId)?.name}
          </Button>
        ))}
        <Row>
          <Button active onPress={() => go("new")}>
            New routine
          </Button>
          <Button onPress={() => go("curated")}>Templates</Button>
          <Button onPress={() => go("calendar")}>Schedule</Button>
          <Button onPress={() => go("workout")}>Start workout</Button>
        </Row>
      </Card>
      <Card>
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
              <Button key={path} onPress={() => go(path)}>
                {name}
              </Button>
            ),
          )}
        </Row>
        <Button onPress={() => go("account")}>Your training account</Button>
        {cloud.user?.admin ? <Button onPress={() => go("admin")}>Administration</Button> : null}
      </Card>
      {state.routines.map((r) => (
        <Card key={r.id}>
          <Title>{r.name}</Title>
          <Info>
            {r.ex.length} exercises · {r.ex.reduce((n, e) => n + e.sets, 0)} sets
          </Info>
          <Row>
            <Button active onPress={() => go("workout/" + r.id)}>
              Start
            </Button>
            <Button onPress={() => go("plan/r/" + r.id)}>Edit</Button>
            <Button onPress={() => go("plan/session/" + r.id)}>Adapt</Button>
            {!state.hidden?.includes("ai") ? (
              <Button onPress={() => go("ai/" + r.id)}>Coach</Button>
            ) : null}
          </Row>
        </Card>
      ))}
    </>
  );
}

function Route(props: ScreenProps & RouteProps) {
  const { state, go, save, route } = props;
  const parts = route.split("/");
  const id = parts.at(-1);
  const routine = state.routines.find((r) => r.id === id);

  if (route === "gyms") {
    return <Gyms {...props} />;
  }

  if (route === "admin") {
    return <Admin {...props} />;
  }

  if (route.startsWith("plan/r/") || route === "new") {
    return <Editor {...props} routine={routine} />;
  }

  if (route.startsWith("plan/session")) {
    return <Adapt {...props} routine={routine ?? state.routines[0]} />;
  }

  if (parts.includes("calendar") || parts.includes("day")) {
    return <Calendar {...props} date={id && /^\d{4}-\d\d-\d\d$/.test(id) ? id : undefined} />;
  }

  if (parts.includes("curated") || parts.includes("get-started")) {
    return <Templates {...props} />;
  }

  if (parts.includes("ai")) {
    return <Coach {...props} routine={routine ?? state.routines[0]} />;
  }

  if (parts.includes("recovery")) {
    return <Recovery {...props} />;
  }

  if (parts.some((part) => ["goal", "measures", "bodyweight"].includes(part))) {
    return <Body {...props} />;
  }

  if (parts[0] === "history") {
    return <Log {...props} id={id} />;
  }

  if (parts.includes("pre-workout") || parts[0] === "workout") {
    return <Recorder {...props} id={id} />;
  }

  if (route === "complete") {
    return (
      <Card>
        <Title>Workout complete!</Title>
        <Button onPress={() => go("history")}>View history</Button>
      </Card>
    );
  }

  if (route === "library") {
    return <Library {...props} />;
  }

  if (route === "tools") {
    return <Tools {...props} />;
  }

  if (route === "transfer") {
    return <Transfer {...props} />;
  }

  if (route === "settings") {
    return (
      <Card>
        <Modules {...props} />
        <Button onPress={() => go("gyms")}>Gyms</Button>
        <Title>Training units</Title>
        <Row>
          {(["kg", "lb"] as const).map((unit) => (
            <Button
              key={unit}
              active={unit === state.unit}
              onPress={() => save((d) => changeProfileUnit(d, unit))}
            >
              {unit}
            </Button>
          ))}
        </Row>
        <Input
          number
          label="Rest between sets (seconds)"
          value={String(state.restSec)}
          set={(text) =>
            save((d) => {
              const seconds = Number(text);

              if (!Number.isInteger(seconds) || seconds < 0 || seconds > 600) {
                throw new Error("Choose a rest time from 0 to 600 seconds.");
              }

              d.restSec = seconds;
            })
          }
        />
        <Title>Effort scale</Title>
        <Row>
          {(["none", "rir", "rpe"] as const).map((scale) => (
            <Button
              key={scale}
              active={(state.effort ?? "none") === scale}
              onPress={() =>
                save((d) => {
                  d.effort = scale;
                })
              }
            >
              {scale.toUpperCase()}
            </Button>
          ))}
        </Row>
        <Button onPress={() => go("transfer")}>Import &amp; export</Button>
        <Button onPress={() => go("account")}>Account &amp; Garmin</Button>
      </Card>
    );
  }

  if (route === "stats") {
    return (
      <Card>
        <Title>Training stats</Title>
        <Lifts {...props} />
        <Info>
          {state.workouts.length} workouts ·{" "}
          {Math.round(state.workouts.reduce((n, w) => n + w.vol, 0))} {state.unit} lifted
        </Info>
        <Button onPress={() => go("stats/recovery")}>Recovery timeline</Button>
        <Button onPress={() => go("bodyweight")}>Body measurements</Button>
        <Button onPress={() => go("history")}>Workout history</Button>
      </Card>
    );
  }

  return <Dashboard {...props} />;
}

function Content({ route, go }: Navigation) {
  const cloud = useCloud();
  const owner = cloud.user?.id ?? "";
  const c = useColors();
  const [local, refresh] = useState<LocalProfile>();
  const [error, report] = useState("");

  const fail = useCallback(
    (cause: unknown) => report(cause instanceof Error ? cause.message : String(cause)),
    [],
  );

  const loaded = useMemo(() => {
    if (!owner && local?.owner === "") {
      return local.value;
    }

    try {
      return readProfile(owner, JSON.stringify(cloud.profile));
    } catch (cause) {
      return cause instanceof Error ? cause : new Error("Unable to open plan");
    }
  }, [owner, cloud.profile, local]);

  const save: ScreenProps["save"] = (mutate, next) => {
    if (loaded instanceof Error) {
      return;
    }

    try {
      const draft = decode(JSON.stringify(loaded));
      mutate(draft);
      saveProfile(owner, loaded, draft);
      report("");
      refresh({ owner, value: draft });

      if (next === "complete") {
        void autoBackup(owner, draft).catch(() =>
          report("Workout saved. WebDAV backup failed. Check Import & export."),
        );
      }

      if (next) {
        go(next);
      }
    } catch (cause) {
      fail(cause);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      {error ? (
        <Button danger onPress={() => report("")}>
          {error}
        </Button>
      ) : null}
      <ScrollView
        key={owner + "/" + route}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: "100%",
          maxWidth: 680,
          alignSelf: "center",
          padding: 14,
          gap: 12,
          paddingBottom: 48,
        }}
      >
        {route !== "plan" ? <Button onPress={() => go("plan")}>Back to plan</Button> : null}
        {loaded instanceof Error ? (
          <Card>
            <Info>{loaded.message}</Info>
            <Button onPress={() => go("account")}>Account</Button>
          </Card>
        ) : (
          <Route route={route} go={go} state={loaded} save={save} fail={fail} />
        )}
      </ScrollView>
    </View>
  );
}

export function Planner(props: Navigation) {
  const system = useColorScheme();
  const theme = useAppState((s) => s.settings.theme);

  return (
    <Theme dark={(theme === "system" ? system : theme) === "dark"}>
      <Content {...props} />
    </Theme>
  );
}

interface RouteProps {
  route: string;
}

interface LocalProfile {
  owner: string;
  value: ReturnType<typeof decode>;
}
