import { MoreIcon } from "../components/icons";
import { QuickLog } from "../components/quick-log";
import type { MaterialColors } from "../components/compose";
import { loadPlates } from "../domain/plates";
import { useAppState } from "../data/store";
import { setNotes } from "../data/actions";
import { count } from "../domain/format";
import { useState } from "react";
import {
  Column,
  Icon,
  IconButton,
  Row,
  Text,
  TextButton,
  ModalBottomSheet,
  FilledTonalButton,
  LinearProgressIndicator,
  useMaterialColors,
} from "../components/compose";
import {
  defaultMinSize,
  fillMaxWidth,
  paddingAll,
  weight,
  semantics,
  verticalScroll,
} from "../components/layout";
import { Action, Caption, Divider, Field, Heading, Page, Panel } from "../components/ui";
import { SetCounters } from "../components/set-counters";
import { TrainingHome } from "./training-home";
import {
  NAMES,
  ROUTINE,
  formatWeight,
  loggedSets,
  totalSets,
  type Lift,
  type Unit,
  type WorkoutKind,
} from "../domain/workout";

export interface WorkoutProps {
  onStart: () => void;
  onPlan: (path: string) => void;
  onLog: (lift: Lift, index: number, reps: number | null) => void;
  onWeight: (lift: Lift) => void;
  onTools: (lift: Lift) => void;
  onDiscard: () => void;
  onSwitch: () => void;
  onSetup: () => void;
  onUnit: (unit: Unit) => void;
}

interface EditingSet {
  lift: Lift;
  index: number;
}

interface WorkoutNotesProps {
  onDiscard: () => void;
  showNotes: boolean;
  setShowNotes: (show: boolean) => void;
}

interface ExerciseSelection {
  lift: Lift;
  index: number;
}

interface ExerciseActions {
  onWeight: WorkoutProps["onWeight"];
  onTools: WorkoutProps["onTools"];
  onLog: WorkoutProps["onLog"];
  onEdit: (selection: ExerciseSelection) => void;
}

interface ActiveExercisesProps extends ExerciseActions {
  kind: WorkoutKind;
}

interface ExerciseCardProps extends ExerciseActions {
  lift: Lift;
}

export function WorkoutScreen({
  onStart,
  onPlan,
  onLog,
  onWeight,
  onTools,
  onDiscard,
  onSwitch,
  onSetup,
  onUnit,
}: WorkoutProps) {
  const id = useAppState((s) => s.active?.id);
  const kind = useAppState((s) => s.active?.kind);
  const startedAt = useAppState((s) => s.active?.startedAt);
  const logged = useAppState((s) => (s.active ? loggedSets(s.active) : 0));
  const total = useAppState((s) => (s.active ? totalSets(s.active) : 0));
  const settingsUnit = useAppState((s) => s.settings.unit);
  const c = useMaterialColors();
  const [editing, setEditing] = useState<EditingSet | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [quick, setQuick] = useState(false);
  const exercises = useAppState((s) => (quick ? s.active?.exercises : undefined));

  const editingReps = useAppState((s) =>
    editing
      ? s.active?.exercises.find((e) => e.lift === editing.lift)?.sets[editing.index]
      : undefined,
  );

  const record = (lift: Lift, index: number, reps: number | null) => {
    onLog(lift, index, reps);
    setEditing(null);
  };

  if (!id || !kind || startedAt === undefined) {
    return (
      <TrainingHome
        onStart={onStart}
        onPlan={onPlan}
        onWeight={onWeight}
        onSwitch={onSwitch}
        onUnit={onUnit}
        onSetup={onSetup}
      />
    );
  }

  return (
    <>
      <Page key={id}>
        <Column verticalArrangement={{ spacedBy: 8 }}>
          <Row
            modifiers={[fillMaxWidth()]}
            horizontalArrangement="spaceBetween"
            verticalAlignment="center"
          >
            <TextButton onClick={() => setQuick(!quick)}>
              <Text>{quick ? "Detailed view" : "Quick log"}</Text>
            </TextButton>
            <Text color={c.primary} style={{ typography: "labelLarge" }}>
              {logged} / {total} sets
            </Text>
          </Row>
          <LinearProgressIndicator progress={logged / total} modifiers={[fillMaxWidth()]} />
        </Column>
        {quick && exercises ? (
          <QuickLog
            exercises={exercises.map((e) => ({
              name: NAMES[e.lift],
              target: formatWeight(e.weight) + " " + settingsUnit + " × 5",
              sets: e.sets.map((reps) => ({
                label: `${formatWeight(e.weight)} ${settingsUnit} × ${reps ?? 5}`,
                done: reps !== null,
                result: reps === 5 ? "✓" : String(reps) + "/5",
                missed: reps !== null && reps < 5,
              })),
              onPress: (index) => {
                if (e.sets[index] === null) {
                  onLog(e.lift, index, 5);
                } else {
                  setEditing({ lift: e.lift, index });
                }
              },
            }))}
          />
        ) : (
          <ActiveExercises
            kind={kind}
            onWeight={onWeight}
            onTools={onTools}
            onLog={onLog}
            onEdit={setEditing}
          />
        )}
        <WorkoutNotes onDiscard={onDiscard} showNotes={showNotes} setShowNotes={setShowNotes} />
      </Page>
      {editing ? (
        <EditSetSheet
          setEditing={setEditing}
          editing={editing}
          editingReps={editingReps}
          c={c}
          record={record}
        />
      ) : null}
    </>
  );
}

function WorkoutNotes({ onDiscard, showNotes, setShowNotes }: WorkoutNotesProps) {
  const notes = useAppState((s) => s.active?.notes ?? "");
  const c = useMaterialColors();

  return (
    <Column verticalArrangement={{ spacedBy: 8 }}>
      <Caption>Tap a set to log it. Tap again to edit.</Caption>
      <Divider />
      <Row modifiers={[fillMaxWidth()]} horizontalArrangement="spaceBetween">
        <TextButton onClick={() => setShowNotes(!showNotes)}>
          <Text>{showNotes ? "Hide note" : notes ? "Edit note" : "Add note"}</Text>
        </TextButton>
        <TextButton onClick={onDiscard}>
          <Text color={c.error}>Discard</Text>
        </TextButton>
      </Row>
      {showNotes ? (
        <Field label="Workout note" multiline value={notes} onChange={setNotes} />
      ) : null}
    </Column>
  );
}

function ActiveExercises({ kind, ...actions }: ActiveExercisesProps) {
  return (
    <>
      {ROUTINE[kind].map((lift) => (
        <ExerciseCard key={lift} lift={lift} {...actions} />
      ))}
    </>
  );
}

function ExerciseCard({ lift, onWeight, onTools, onLog, onEdit }: ExerciseCardProps) {
  const e = useAppState((s) => s.active?.exercises.find((exercise) => exercise.lift === lift));

  const history = useAppState((s) => s.history);

  const previous = history.find((session) =>
    session.exercises.some(
      (exercise) => exercise.lift === lift && exercise.sets.some((reps) => reps !== null),
    ),
  );

  const unit = useAppState((s) => s.active?.unit);
  const inventory = useAppState((s) => s.settings.plates);
  const bar = useAppState((s) => s.settings.bar);

  if (!e) {
    return null;
  }

  const load = inventory && unit ? loadPlates(e.weight, bar, unit, inventory) : null;
  const last = previous?.exercises.find((x) => x.lift === e.lift);
  const previousUnit = previous?.unit;
  const done = e.sets.every((r) => r !== null);

  return (
    <Panel compact>
      <Row
        modifiers={[fillMaxWidth()]}
        horizontalArrangement="spaceBetween"
        verticalAlignment="center"
      >
        <Column modifiers={[weight(1)]} verticalArrangement={{ spacedBy: 2 }}>
          <Text style={{ typography: "titleMedium", fontWeight: "600" }}>{NAMES[e.lift]}</Text>
          <Caption>
            {e.sets.length} × 5 reps{done ? " · Logged" : ""}
          </Caption>
        </Column>
        <TextButton
          onClick={() => onWeight(e.lift)}
          modifiers={[
            semantics({
              contentDescription: `Edit ${NAMES[e.lift]} weight`,
            }),
          ]}
        >
          <Text style={{ typography: "titleLarge", fontWeight: "600" }}>
            {formatWeight(e.weight)} {unit}
          </Text>
        </TextButton>
        <IconButton onClick={() => onTools(e.lift)}>
          <Icon source={MoreIcon} contentDescription={`Warm-up & plates for ${NAMES[e.lift]}`} />
        </IconButton>
      </Row>
      <SetCounters
        exercise={e}
        onPress={(i) =>
          e.sets[i] === null ? onLog(e.lift, i, 5) : onEdit({ lift: e.lift, index: i })
        }
      />
      {load && unit && !load.exact ? (
        <Caption>
          {load.below
            ? `Your plates load ${formatWeight(load.below.loaded)} ${unit}, not ${formatWeight(e.weight)} ${unit}.`
            : `Your plates can't load ${formatWeight(e.weight)} ${unit}.`}
        </Caption>
      ) : null}
      {last && previousUnit ? (
        <Caption>{`Last: ${formatWeight(last.weight)} ${previousUnit} · ${last.sets.map((r) => r ?? "–").join("/")}`}</Caption>
      ) : null}
    </Panel>
  );
}

interface EditSetSheetProps {
  setEditing: (value: EditingSet | null) => void;
  editing: EditingSet;
  editingReps: number | null | undefined;
  c: MaterialColors;
  record: (lift: Lift, index: number, reps: number | null) => void;
}

function EditSetSheet({ setEditing, editing, editingReps, c, record }: EditSetSheetProps) {
  return (
    <ModalBottomSheet onDismissRequest={() => setEditing(null)} skipPartiallyExpanded>
      <Column
        modifiers={[fillMaxWidth(), paddingAll(24), verticalScroll()]}
        verticalArrangement={{ spacedBy: 16 }}
      >
        <Heading>
          {NAMES[editing.lift]} · Set {editing.index + 1}
        </Heading>
        <Caption>
          {(editingReps ?? null) === null
            ? "Not logged."
            : `Logged: ${count(editingReps ?? 0, "rep")}.`}
        </Caption>
        <Column verticalArrangement={{ spacedBy: 8 }}>
          {[
            [5, 4, 3],
            [2, 1, 0],
          ].map((row) => (
            <Row key={row[0]} modifiers={[fillMaxWidth()]} horizontalArrangement={{ spacedBy: 8 }}>
              {row.map((reps) => (
                <FilledTonalButton
                  key={reps}
                  modifiers={[weight(1), defaultMinSize({ minHeight: 56 })]}
                  colors={
                    editingReps === reps
                      ? {
                          containerColor: c.primary,
                          contentColor: c.onPrimary,
                        }
                      : undefined
                  }
                  onClick={() => record(editing.lift, editing.index, reps)}
                >
                  <Text style={{ typography: "titleMedium" }} maxLines={1}>
                    {reps} {reps === 1 ? "rep" : "reps"}
                  </Text>
                </FilledTonalButton>
              ))}
            </Row>
          ))}
        </Column>
        <Action onPress={() => record(editing.lift, editing.index, null)} subtle>
          Clear set
        </Action>
      </Column>
    </ModalBottomSheet>
  );
}
