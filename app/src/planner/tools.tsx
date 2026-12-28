import { appState, aiPlanResponse, parsePayload, type AiPlanResult } from "@/shared/lib/schemas";
import { RemoteBackup } from "./remote-backup";
import { useState } from "react";
import { currentGym } from "@/domain/training/programs";
import { range } from "./preferences";
import { estimate1RM } from "@/domain/training/onerm";
import {
  effectivePlateSetup,
  platesFor,
  COMMON_PLATES,
  togglePlate,
} from "@/domain/training/plates";
import { buildPlanBundle, parsePlan, mergePlan } from "@/features/plan/plan-share";
import { parseImport, mergeImport } from "@/features/settings/import-csv";
import { workoutsToCsv } from "@/features/settings/export-csv";
import { buildDigest } from "@/features/assistant/ai";
import type { Routine } from "@/shared/lib/types";
import { cloudApi } from "../data/cloud";
import { shareTrainingFile } from "../data/exports";
import { nameOf } from "./model";
import { Card, Title, Info, Button, Input, Row, fmt, type ScreenProps } from "./ui";

export function Tools({ state, save }: ScreenProps) {
  const [load, set] = useState(state.unit === "kg" ? "100" : "225");
  const [reps, count] = useState("5");
  const setup = effectivePlateSetup(state.unit, currentGym(state)?.plates ?? state.plates);
  const plates = platesFor(Number(load), setup);
  const estimate = estimate1RM(load, reps);

  return (
    <Card>
      <Title>Barbell calculator</Title>
      <Row>
        <Input label={"Total " + state.unit} value={load} set={set} number />
        <Input label="Reps" value={reps} set={count} number />
      </Row>
      <Info>
        Estimated one-rep max ·{" "}
        {estimate ? fmt(estimate) + " " + state.unit + range(Number(load), Number(reps)) : "—"}
      </Info>
      <Title>Plates per side</Title>
      <Info>
        {plates
          ? plates.perSide.map((p) => p.count + " × " + p.w).join(" + ") +
            " · " +
            plates.achieved +
            " " +
            state.unit
          : "No plates required or available"}
      </Info>
      <Input
        number
        label="Bar weight"
        value={String(setup.bar)}
        set={(text) =>
          save((d) => {
            (currentGym(d) ?? d).plates = { ...setup, on: true, bar: Number(text) };
          })
        }
      />
      <Row>
        {COMMON_PLATES[state.unit].map((p) => (
          <Button
            key={p}
            active={setup.avail.includes(p)}
            onPress={() =>
              save((d) => {
                const gym = currentGym(d);
                togglePlate(gym ? { unit: d.unit, plates: gym.plates } : d, p);
              })
            }
          >
            {p}
          </Button>
        ))}
      </Row>
    </Card>
  );
}

export function Transfer({ state, save, fail }: ScreenProps) {
  const [raw, set] = useState("");
  const [confirm, ask] = useState("");

  return (
    <Card>
      <Title>Import &amp; export</Title>
      <Button
        onPress={() =>
          void shareTrainingFile(JSON.stringify(buildPlanBundle(state)), "plan.json").catch(fail)
        }
      >
        Share plan
      </Button>
      <Button
        onPress={() =>
          void shareTrainingFile(workoutsToCsv(state, nameOf), "workouts.csv").catch(fail)
        }
      >
        Export workouts
      </Button>
      <Button
        onPress={() => void shareTrainingFile(JSON.stringify(state), "training.json").catch(fail)}
      >
        Back up planner
      </Button>
      <RemoteBackup state={state} fail={fail} />
      <Input
        multi
        label="Paste plan JSON or training CSV"
        value={raw}
        set={(value) => {
          set(value);
          ask("");
        }}
      />
      <Row>
        {["Plan", "CSV", "Backup"].map((mode) => (
          <Button
            key={mode}
            disabled={!raw.trim()}
            onPress={() =>
              confirm === mode
                ? save((d) => {
                    if (mode === "Backup") {
                      Object.assign(d, parsePayload(appState, JSON.parse(raw)));
                    } else if (mode === "Plan") {
                      mergePlan(d, parsePlan(raw), { schedule: true });
                    } else {
                      const data = parseImport(raw, { unit: d.unit });

                      if ("error" in data) {
                        throw new Error(data.error);
                      }

                      mergeImport(d, data);
                    }
                  }, "plan")
                : ask(mode)
            }
          >
            {confirm === mode
              ? mode === "Backup"
                ? "Confirm replace from"
                : "Confirm merge"
              : "Import"}{" "}
            {mode}
          </Button>
        ))}
      </Row>
    </Card>
  );
}

export function Coach({ state, fail, routine }: ScreenProps & CoachProps) {
  const [response, set] = useState<AiPlanResult>();

  if (!routine) {
    return <Info>Create a routine first.</Info>;
  }

  return (
    <Card>
      <Title>Coach · {routine.name}</Title>
      <Info>Share your training summary with the configured AI coach for a suggested workout.</Info>
      <Button
        onPress={() =>
          void cloudApi("/api/ai/next-workout", {
            method: "POST",
            body: JSON.stringify({ digest: buildDigest(state, routine) }),
          })
            .then((data) => set(parsePayload(aiPlanResponse, data)))
            .catch(fail)
        }
      >
        Request suggestions
      </Button>
      {response ? (
        <>
          <Info>{response.suggestion.summary}</Info>
          {response.suggestion.entries.map((e, i) => (
            <Info key={i}>
              {nameOf(e.swapTo ?? e.id)} · {e.sets} × {e.reps ?? e.sec ?? e.min} ·{" "}
              {e.weight ?? e.speed} {e.note}
            </Info>
          ))}
        </>
      ) : null}
    </Card>
  );
}

interface CoachProps {
  routine?: Routine;
}
