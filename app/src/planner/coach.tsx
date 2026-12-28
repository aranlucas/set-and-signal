import { useEffect, useState } from "react";
import { Column, Text } from "../components/compose";
import { weight } from "../components/layout";
import { aiStatusResponse, jsonValue, parsePayload } from "@/shared/lib/schemas";
import type { Routine, Weekday } from "@/shared/lib/types";
import { cloudApi, useCloud } from "../data/cloud";
import { useAppState } from "../data/store";
import { NAMES, ROUTINE } from "../domain/workout";
import { nameOf, startRoutine } from "./model";
import { demo, mcpEndpoint, shareLabel, sharePlannerText } from "./platform";
import {
  addProgram,
  editProgram,
  reviewProgram,
  targetText,
  type ProgramDraft,
} from "./program-draft";
import { DAY_NAMES, routineDays, supersetLabels, WEEK } from "./routine-draft";
import { RoutineForm } from "./routines";
import {
  Button,
  Card,
  DayPicker,
  Info,
  Input,
  Row,
  Rule,
  Title,
  useColors,
  PlanPage,
  Inline,
  type ScreenProps,
} from "./ui";

interface PreviewProps extends ScreenProps {
  draft: ProgramDraft;
  change: (draft: ProgramDraft | null) => void;
}

function Preview(props: PreviewProps) {
  const { draft, change, save, state } = props;
  const c = useColors();
  const [editing, edit] = useState<Routine | null>(null);
  const lifting = useAppState((s) => !!s.active);

  if (editing) {
    return (
      <RoutineForm
        {...props}
        before={
          <Row>
            <Button plain onPress={() => edit(null)}>
              Cancel edit
            </Button>
          </Row>
        }
        initial={editing}
        days={routineDays(draft, editing.id)}
        title="Edit draft"
        action="Update draft"
        onConfirm={(routine, days) => {
          change(editProgram(draft, routine, days));
          edit(null);
        }}
      />
    );
  }

  const first = draft.routines[0];

  const store = (start: boolean) =>
    save(
      (d) => {
        addProgram(d, draft);

        if (start) {
          startRoutine(d, first);
        }
      },
      start ? "workout" : "plan",
    );

  return (
    <PlanPage go={props.go}>
      <Card>
        <Title>Review your plan</Title>
        {draft.summary ? <Info>{draft.summary}</Info> : null}
        <Info>
          Check the targets in {draft.unit}. Saving adds new routines and repeat days alongside your
          existing schedule.
        </Info>
      </Card>
      {draft.routines.map((routine) => {
        const groups = supersetLabels(routine.ex);

        const times = WEEK.flatMap((day) =>
          (draft.week[day] ?? [])
            .filter((slot) => slot.routineId === routine.id)
            .map((slot) =>
              [DAY_NAMES[day].slice(0, 3), slot.start, slot.label].filter(Boolean).join(" "),
            ),
        );

        return (
          <Card key={routine.id}>
            <Inline>
              <Column modifiers={[weight(1)]} verticalArrangement={{ spacedBy: 3 }}>
                <Title>{routine.name}</Title>
                <Info>{times.length ? times.join(" · ") : "Unscheduled"}</Info>
              </Column>
              <Button
                icon="edit"
                label={"Edit draft " + routine.name}
                onPress={() => {
                  edit(routine);
                }}
              >
                Edit
              </Button>
            </Inline>
            <Rule />
            {routine.ex.map((cfg, index) => (
              <Column key={index} verticalArrangement={{ spacedBy: 3 }}>
                {groups.has(index) ? <Info>{groups.get(index)}</Info> : null}
                <Text color={c.onSurface} style={{ fontWeight: "600", fontSize: 16 }}>
                  {nameOf(cfg.id)}
                </Text>
                <Info>{targetText(cfg, draft.unit)}</Info>
              </Column>
            ))}
          </Card>
        );
      })}
      <Button primary onPress={() => store(false)}>
        Save plan
      </Button>
      {draft.routines.length === 1 && !state.active && !lifting ? (
        <Button icon="play" onPress={() => store(true)}>
          Save &amp; start workout
        </Button>
      ) : null}
      <Button
        plain
        onPress={() => {
          change(null);
        }}
      >
        Discard draft
      </Button>
    </PlanPage>
  );
}

interface HandoffProps {
  endpoint: string;
  request: string | null;
  review: (raw: string) => void;
}

function Handoff({ endpoint, request, review }: HandoffProps) {
  const [raw, set] = useState("");
  const [message, notify] = useState("");
  const c = useColors();

  const share = (text: string) => {
    void sharePlannerText(text)
      .then(notify)
      .catch(() => notify("Select the text to copy it manually."));
  };

  return (
    <>
      <Card>
        <Title>Use an MCP assistant</Title>
        {endpoint ? (
          <>
            <Info>
              Connect your assistant to this server and sign in with the same training account.
            </Info>
            <Text color={c.onSurface} style={{ fontSize: 15 }}>
              {endpoint}
            </Text>
            <Button onPress={() => share(endpoint)}>{shareLabel} server URL</Button>
          </>
        ) : (
          <Info>
            Use the /mcp address of your Set &amp; Signal server. You can also paste a plan here
            while offline.
          </Info>
        )}
        {request ? (
          <>
            <Text color={c.onSurfaceVariant} style={{ fontSize: 15, lineHeight: 22 }}>
              {request}
            </Text>
            <Button primary onPress={() => share(request)}>
              {shareLabel} prompt
            </Button>
          </>
        ) : (
          <Info>Complete the workout details above to copy a prompt.</Info>
        )}
        {message ? <Info>{message}</Info> : null}
      </Card>
      <Card>
        <Title>Paste a plan</Title>
        <Input
          multi
          label="Program JSON"
          placeholder='{"routines": […], "week": {…}}'
          maxLength={120000}
          value={raw}
          set={set}
        />
        <Button primary disabled={!raw.trim()} onPress={() => review(raw)}>
          Review plan
        </Button>
      </Card>
    </>
  );
}

interface CoachProps extends ScreenProps {
  routine?: Routine;
}

export function Coach(props: CoachProps) {
  const { state, routine, go } = props;
  const { user, base } = useCloud();
  const [mcp, selectMcp] = useState(demo);
  const [weekly, repeat] = useState(false);
  const [selectedDays, choose] = useState<Weekday[] | null>(null);
  const schedule = routine ? routineDays(state, routine.id) : state.fivefoldDays;
  const days: Weekday[] = selectedDays ?? (schedule?.length ? schedule : [1, 3, 5]);
  const next = useAppState((s) => s.next);

  const [customPrompt, set] = useState<string | null>(null);

  const lifting = weekly
    ? "Alternate 5×5 workouts A and B, starting with " +
      next +
      ". Squat each day. Pair bench press and row on A, overhead press and one set of five deadlifts on B."
    : "Build a 5×5 session around " +
      ROUTINE[next].map((id) => NAMES[id].toLowerCase()).join(", ") +
      (next === "B" ? ". Use one set of five deadlifts." : ".");

  const prompt =
    customPrompt ??
    (routine
      ? "Adapt " +
        routine.name +
        (weekly ? " into a week of 40-minute sessions." : " for a 40-minute session.")
      : lifting);

  const [shareHistory, include] = useState(false);
  const [status, show] = useState<"loading" | "enabled" | "disabled" | "offline">("loading");
  const [busy, submit] = useState(false);
  const [error, report] = useState("");
  const [draft, change] = useState<ProgramDraft | null>(null);
  const c = useColors();

  useEffect(() => {
    if (!user || mcp) {
      return;
    }

    let current = true;
    void cloudApi("/api/ai/status")
      .then((body) => {
        if (current) {
          show(parsePayload(aiStatusResponse, body).enabled ? "enabled" : "disabled");
        }

        return body;
      })
      .catch(() => {
        if (current) {
          show("offline");
        }
      });

    return () => {
      current = false;
    };
  }, [user, mcp]);

  if (draft) {
    return <Preview {...props} draft={draft} change={change} />;
  }

  const ordered = weekly ? WEEK.filter((day) => days.includes(day)) : [];
  const ready = !!prompt.trim() && (!weekly || !!ordered.length);

  const when = weekly
    ? "a weekly plan for " + ordered.map((d) => DAY_NAMES[d]).join(", ")
    : "one unscheduled workout";

  const request =
    "Draft " +
    when +
    " in " +
    state.unit +
    ". " +
    prompt.trim() +
    (routine
      ? " Use the saved routine with ID " + JSON.stringify(routine.id) + " as a reference."
      : "") +
    " Use get_routines and search_exercises. Call preview_program with only new routines and their weekly slots. Return the sanitized JSON for review. Do not save changes.";

  const generate = async () => {
    if (busy || !ready) {
      return;
    }

    submit(true);
    report("");

    const routineId = routine?.id;

    try {
      const result = await cloudApi("/api/ai/program", {
        method: "POST",
        body: JSON.stringify({
          prompt: prompt.trim(),
          days: ordered,
          routineId,
          includeHistory: shareHistory,
        }),
      });

      change(reviewProgram(result, state.unit));
    } catch (cause) {
      report(cause instanceof Error ? cause.message : "Could not generate a plan. Try again.");
    }

    submit(false);
  };

  return (
    <PlanPage go={go}>
      <Title>Plan with AI</Title>
      <Row>
        <Button
          grow
          selected={!mcp}
          disabled={busy}
          onPress={() => {
            selectMcp(false);
            report("");
          }}
        >
          In app
        </Button>
        <Button
          grow
          selected={mcp}
          disabled={busy}
          onPress={() => {
            selectMcp(true);
            report("");
          }}
        >
          MCP assistant
        </Button>
      </Row>
      <Card>
        <Row>
          <Button grow selected={!weekly} disabled={busy} onPress={() => repeat(false)}>
            One workout
          </Button>
          <Button grow selected={weekly} disabled={busy} onPress={() => repeat(true)}>
            Weekly plan
          </Button>
        </Row>
        {weekly ? <DayPicker days={days} change={choose} disabled={busy} /> : null}
        {weekly && !days.length ? <Info>Choose at least one training day.</Info> : null}
        {routine ? (
          <Info>
            Based on {routine.name} · {routine.ex.length} exercises
          </Info>
        ) : null}
        <Input
          multi
          disabled={busy}
          label="Goals, equipment and time"
          maxLength={1200}
          value={prompt}
          set={set}
          placeholder="Full body, dumbbells only, 35 minutes"
        />
        <Row>
          <Button plain disabled={busy} onPress={() => set(routine ? lifting : null)}>
            5×5
          </Button>
          <Button
            plain
            disabled={busy}
            onPress={() => set("Full-body workout, dumbbells only, 30 minutes. ")}
          >
            Dumbbells
          </Button>
          <Button
            plain
            disabled={busy}
            onPress={() => set("At home with no equipment. Keep it under 20 minutes. ")}
          >
            At home
          </Button>
        </Row>
        {!mcp && user && status === "enabled" ? (
          <>
            <Button
              label="Use recent sets"
              check={shareHistory}
              disabled={busy}
              onPress={() => include(!shareHistory)}
            >
              Use recent sets · {shareHistory ? "On" : "Off"}
            </Button>
            <Info>
              ZeroRouter receives this request{routine ? ", the selected routine" : ""}
              {shareHistory ? " and up to eight workouts of recent sets" : ""}. It keeps prompts and
              replies for about 14 days.
            </Info>
            <Button
              icon="ai"
              primary
              disabled={busy || !ready}
              onPress={() => void generate().catch(props.fail)}
            >
              {busy ? "Building draft…" : "Generate plan"}
            </Button>
          </>
        ) : null}
      </Card>
      {mcp ? (
        <Handoff
          endpoint={mcpEndpoint(base)}
          request={ready ? request : null}
          review={(raw) => {
            try {
              change(reviewProgram(parsePayload(jsonValue, JSON.parse(raw)), state.unit));
              report("");
            } catch (cause) {
              report(
                cause instanceof SyntaxError
                  ? "Paste just the JSON from your assistant."
                  : cause instanceof Error
                    ? cause.message
                    : "Check the program and try again.",
              );
            }
          }}
        />
      ) : !user ? (
        <Card>
          <Title>{demo ? "Offline demo" : "Sign in to generate a plan"}</Title>
          <Info>
            In-app planning needs an AI-enabled server. You can review a plan from an MCP assistant
            on this device.
          </Info>
          {!demo ? (
            <Button primary onPress={() => go("account")}>
              Your training account
            </Button>
          ) : null}
          <Button onPress={() => selectMcp(true)}>Use MCP assistant</Button>
        </Card>
      ) : status !== "enabled" ? (
        <Card>
          <Info>
            {status === "loading"
              ? "Checking AI availability…"
              : status === "disabled"
                ? "In-app AI is off on this server. An MCP assistant can still draft your plan."
                : "Can’t reach the AI service. Check your connection or use an MCP assistant."}
          </Info>
          <Button onPress={() => selectMcp(true)}>Use MCP assistant</Button>
        </Card>
      ) : null}
      {error ? (
        <Text color={c.error} style={{ fontSize: 16 }}>
          {error}
        </Text>
      ) : null}
    </PlanPage>
  );
}
