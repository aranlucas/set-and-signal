import { useState, useMemo, useCallback } from "react";
import { useWindowDimensions } from "react-native";
import { Dashboard } from "./dashboard";
import { WIDE_SCREEN } from "../components/dimensions";
import { changeProfileUnit } from "@/domain/training/units";
import { useCloud } from "../data/cloud";
import { decode, readProfile, saveProfile, saveActiveWorkout } from "./model";
import { Complete, Recorder, Log } from "./workout";
import { Calendar, Recovery, Body } from "./progress";
import { Library, Templates, Editor, Adapt } from "./routines";
import { PlanPage, Card, Info, Title, Button, Row, Input, type ScreenProps } from "./ui";
import { Modules, Gyms, Lifts } from "./preferences";
import { autoBackup } from "./remote-backup";
import { Admin } from "./admin";
import { Tools, Transfer } from "./tools";
import { Coach } from "./coach";

interface Navigation {
  route: string;
  go: (route: string) => void;
}

function Route(props: ScreenProps & RouteProps) {
  const { state, go, route } = props;
  const { width, fontScale } = useWindowDimensions();
  const parts = route.split("/");
  const id = parts.at(-1);
  const routine = state.routines.find((r) => r.id === id);

  if (parts[0] === "customize" && (id === "A" || id === "B")) {
    return <Editor {...props} workout={id} />;
  }

  if (parts[0] === "copy" && routine) {
    return <Editor {...props} copy={routine} />;
  }

  if (route.startsWith("plan/r/") || route === "new") {
    return <Editor {...props} routine={route === "new" ? undefined : routine} />;
  }

  if (parts.includes("ai")) {
    return <Coach {...props} routine={parts.length > 1 ? routine : undefined} />;
  }

  if (parts.includes("pre-workout") || parts[0] === "workout") {
    return <Recorder {...props} id={id} />;
  }

  const dashboard = route === "plan";

  return (
    <PlanPage go={go} dashboard={dashboard} wide={dashboard && width / fontScale >= WIDE_SCREEN}>
      <PlanContent {...props} />
    </PlanPage>
  );
}

function PlanContent(props: ScreenProps & RouteProps) {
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

  if (route.startsWith("plan/session")) {
    return <Adapt {...props} routine={routine ?? state.routines[0]} />;
  }

  if (parts.includes("calendar") || parts.includes("day")) {
    return <Calendar {...props} date={id && /^\d{4}-\d\d-\d\d$/.test(id) ? id : undefined} />;
  }

  if (parts.includes("curated") || parts.includes("get-started")) {
    return <Templates {...props} />;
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

  if (parts[0] === "complete") {
    return <Complete {...props} id={parts[1]} />;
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
              selected={unit === state.unit}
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
              selected={(state.effort ?? "none") === scale}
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

  return <Dashboard state={state} go={go} save={save} />;
}

export function Planner({ route, go }: Navigation) {
  const cloud = useCloud();
  const owner = cloud.user?.id ?? "";
  const [local, refresh] = useState<LocalProfile>();
  const [error, report] = useState("");

  const fail = useCallback(
    (cause: unknown) => report(cause instanceof Error ? cause.message : String(cause)),
    [],
  );

  const loaded = useMemo(() => {
    if (local?.owner === owner && (!owner || local.profile === cloud.profile)) {
      return local.value;
    }

    try {
      return readProfile(owner, JSON.stringify(cloud.profile));
    } catch (cause) {
      return cause instanceof Error ? cause : new Error("Unable to open plan");
    }
  }, [owner, cloud.profile, local]);

  const saveActive: ScreenProps["saveActive"] = (active) => {
    if (loaded instanceof Error) {
      return;
    }

    try {
      const value = saveActiveWorkout(owner, loaded, active);
      refresh({ owner, value, profile: cloud.profile });
      report("");
    } catch (cause) {
      fail(cause);
    }
  };

  const save: ScreenProps["save"] = (mutate, next) => {
    if (loaded instanceof Error) {
      return;
    }

    const completed = next?.startsWith("complete/");

    try {
      const draft = decode(JSON.stringify(loaded));
      mutate(draft);
      saveProfile(owner, loaded, draft);
      report("");
      refresh({ owner, value: draft, profile: cloud.profile });

      if (completed) {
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
    <>
      {error ? (
        <Button danger onPress={() => report("")}>
          {error}
        </Button>
      ) : null}
      {loaded instanceof Error ? (
        <PlanPage go={go}>
          <Card>
            <Info>{loaded.message}</Info>
            <Button onPress={() => go("account")}>Account</Button>
          </Card>
        </PlanPage>
      ) : (
        <Route
          key={owner + "/" + route}
          route={route}
          go={go}
          state={loaded}
          save={save}
          saveActive={saveActive}
          fail={fail}
        />
      )}
    </>
  );
}

interface RouteProps {
  route: string;
}

interface LocalProfile {
  owner: string;
  profile: ReturnType<typeof useCloud>["profile"];
  value: ReturnType<typeof decode>;
}
