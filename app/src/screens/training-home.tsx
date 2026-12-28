import { useWindowDimensions } from "react-native";
import { isoOf } from "@/shared/lib/dates";
import { useAppState } from "../data/store";
import { useToday } from "../data/use-today";
import { useTrainingOverview } from "../data/training-overview";
import { count, formatWeight, sessionDate, workoutDate } from "../domain/format";
import { NAMES, ROUTINE, loggedSets } from "../domain/workout";
import {
  Button,
  Card,
  Column,
  FilledTonalButton,
  FlowRow,
  Icon,
  Row,
  Text,
  TextButton,
  useMaterialColors,
} from "../components/compose";
import { graphite } from "../components/palette";
import { WIDE_SCREEN } from "../components/dimensions";
import {
  AddIcon,
  CoachIcon,
  EditIcon,
  ForwardIcon,
  PlayIcon,
  SwitchIcon,
} from "../components/icons";
import {
  background,
  clickable,
  defaultMinSize,
  fillMaxWidth,
  padding,
  paddingAll,
  semantics,
  weight,
} from "../components/layout";
import { roundedClip } from "../components/modifiers";
import { Action, Caption, Choices, Divider, Page, Panel, SectionTitle } from "../components/ui";
import { WeekStrip } from "../components/week-strip";
import type { WorkoutProps } from "./workout-screen";

type HomeProps = Pick<
  WorkoutProps,
  "onStart" | "onSwitch" | "onWeight" | "onSetup" | "onUnit" | "onPlan"
>;

type PlanProps = Pick<HomeProps, "onPlan">;

export function TrainingHome(props: HomeProps) {
  const c = useMaterialColors();
  const { width, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= WIDE_SCREEN;
  const history = useAppState((s) => s.history);
  const today = useToday(history);
  const { resume, scheduled, error, week, account } = useTrainingOverview(isoOf(today));
  const last = history[0];

  const trainedToday =
    last && last.finishedAt !== null && isoOf(new Date(last.finishedAt)) === isoOf(today);

  const onboarded = useAppState((s) => s.onboarded);
  const unit = useAppState((s) => s.settings.unit);
  const { onPlan } = props;

  const workout = resume ? (
    <Panel highlighted>
      <Caption>Workout in progress</Caption>
      <Text style={{ typography: "headlineSmall", fontWeight: "700" }}>{resume.name}</Text>
      <Action onPress={() => onPlan(resume.path)}>Resume workout</Action>
    </Panel>
  ) : (
    <NextWorkout
      onStart={props.onStart}
      onSwitch={props.onSwitch}
      onWeight={props.onWeight}
      planned={week?.lifting && !trainedToday}
    />
  );

  const agenda = (
    <>
      {scheduled?.length ? (
        <Panel>
          <SectionTitle>Scheduled today</SectionTitle>
          {scheduled.map(({ routine, key, start, label }) => (
            <FilledTonalButton
              key={key}
              modifiers={[fillMaxWidth()]}
              onClick={() => onPlan("workout/" + routine.id)}
            >
              <Text>{[start, routine.name, label].filter(Boolean).join(" · ")}</Text>
              <Icon source={ForwardIcon} size={18} />
            </FilledTonalButton>
          ))}
        </Panel>
      ) : null}
      {error ? (
        <Action secondary onPress={() => onPlan("plan")}>
          {error}
        </Action>
      ) : null}
    </>
  );

  const context = (
    <Column verticalArrangement={{ spacedBy: 16 }}>
      {wide ? agenda : null}
      <Panel>
        <WeekStrip
          history={history}
          today={today}
          week={week}
          account={account}
          onDay={(date) => onPlan("calendar/" + date)}
        />
      </Panel>
      {wide ? <PlanOptions onPlan={onPlan} /> : null}
      {!onboarded && !resume ? (
        <Panel>
          <Row
            modifiers={[fillMaxWidth()]}
            horizontalArrangement="spaceBetween"
            verticalAlignment="center"
          >
            <SectionTitle>Starting weights</SectionTitle>
            <TextButton onClick={props.onSetup}>
              <Text>Set up my 5×5</Text>
            </TextButton>
          </Row>
          <Choices
            values={[
              { value: "lb", label: "Pounds" },
              { value: "kg", label: "Kilograms" },
            ]}
            value={unit}
            onChange={props.onUnit}
          />
        </Panel>
      ) : null}
      {last ? (
        <Panel>
          <Row modifiers={[fillMaxWidth()]} horizontalArrangement="spaceBetween">
            <Caption>Last workout</Caption>
            <Caption>{sessionDate(last)}</Caption>
          </Row>
          <SectionTitle>
            Workout {last.kind} · {count(loggedSets(last), "set")}
          </SectionTitle>
          <Caption>
            {last.exercises
              .map((e) => NAMES[e.lift] + " " + formatWeight(e.weight) + " " + last.unit)
              .join(" · ")}
          </Caption>
        </Panel>
      ) : null}
    </Column>
  );

  return (
    <Page wide={wide}>
      <Row
        modifiers={[fillMaxWidth()]}
        horizontalArrangement="spaceBetween"
        verticalAlignment="center"
      >
        <Text
          color={c.onSurface}
          style={{ typography: "titleLarge", fontWeight: "700", fontSize: wide ? 30 : 20 }}
        >
          {workoutDate(+today)}
        </Text>
        <TextButton onClick={() => onPlan("calendar")}>
          <Text>Schedule</Text>
        </TextButton>
      </Row>
      {wide ? (
        <Row modifiers={[fillMaxWidth()]} horizontalArrangement={{ spacedBy: 24 }}>
          <Column modifiers={[weight(3)]}>{workout}</Column>
          <Column modifiers={[weight(2)]}>{context}</Column>
        </Row>
      ) : (
        <Column verticalArrangement={{ spacedBy: 12 }}>
          {scheduled?.length || error ? agenda : null}
          {workout}
          <FlowRow
            modifiers={[fillMaxWidth()]}
            horizontalArrangement={{ spacedBy: 8 }}
            verticalArrangement={{ spacedBy: 8 }}
          >
            <FilledTonalButton modifiers={[weight(1)]} onClick={() => onPlan("ai")}>
              <Icon source={CoachIcon} size={18} />
              <Text style={{ typography: "labelLarge" }}>Plan with AI</Text>
            </FilledTonalButton>
            <FilledTonalButton modifiers={[weight(1)]} onClick={() => onPlan("new")}>
              <Icon source={AddIcon} size={18} />
              <Text style={{ typography: "labelLarge" }}>New routine</Text>
            </FilledTonalButton>
          </FlowRow>
          {context}
        </Column>
      )}
    </Page>
  );
}

interface NextProps extends Pick<HomeProps, "onStart" | "onSwitch" | "onWeight"> {
  planned?: boolean;
}

function NextWorkout({ onStart, onSwitch, onWeight, planned }: NextProps) {
  const c = useMaterialColors();
  const next = useAppState((s) => s.next);
  const plans = useAppState((s) => s.plans);
  const unit = useAppState((s) => s.settings.unit);
  const rest = useAppState((s) => s.settings.restSeconds);
  const sets = next === "A" ? 15 : 11;
  const minutes = Math.ceil((300 + 3 * 60 + sets * 15 + (sets - 3) * rest) / 60);

  return (
    <Card
      modifiers={[fillMaxWidth(), roundedClip(20)]}
      colors={{ containerColor: c.surfaceContainerLow }}
    >
      <Column
        modifiers={[fillMaxWidth(), background(graphite.surface), padding(20, 18, 16, 18)]}
        verticalArrangement={{ spacedBy: 8 }}
      >
        <Text
          color={graphite.accent}
          style={{ typography: "labelLarge", fontWeight: "600", letterSpacing: 0.5 }}
        >
          StrongLifts 5×5{planned ? " · Today" : ""}
        </Text>
        <FlowRow
          modifiers={[fillMaxWidth()]}
          horizontalArrangement="spaceBetween"
          verticalArrangement={{ spacedBy: 6 }}
        >
          <Text
            color={graphite.text}
            style={{
              typography: "headlineMedium",
              fontSize: 34,
              fontWeight: "700",
              letterSpacing: -1,
            }}
          >
            Workout {next}
          </Text>
          <TextButton onClick={onSwitch} colors={{ contentColor: graphite.text }}>
            <Icon source={SwitchIcon} size={18} />
            <Text style={{ typography: "labelLarge" }}>Switch A / B</Text>
          </TextButton>
        </FlowRow>
        <Text color={graphite.muted} style={{ typography: "bodyMedium" }}>
          3 exercises · {sets} sets · ~{minutes} min
        </Text>
      </Column>
      <Column modifiers={[fillMaxWidth(), paddingAll(16)]} verticalArrangement={{ spacedBy: 12 }}>
        {ROUTINE[next].map((lift, index) => (
          <Column key={lift} verticalArrangement={{ spacedBy: 12 }}>
            {index ? <Divider /> : null}
            <Row
              modifiers={[fillMaxWidth()]}
              verticalAlignment="center"
              horizontalArrangement={{ spacedBy: 8 }}
            >
              <Column modifiers={[weight(1)]} verticalArrangement={{ spacedBy: 3 }}>
                <SectionTitle>{NAMES[lift]}</SectionTitle>
                <Caption>{lift === "deadlift" ? "1 × 5" : "5 × 5"} reps</Caption>
              </Column>
              <TextButton
                onClick={() => onWeight(lift)}
                colors={{ containerColor: c.secondaryContainer, contentColor: c.onSurface }}
                modifiers={[
                  defaultMinSize({ minHeight: 48 }),
                  semantics({ contentDescription: "Edit " + NAMES[lift] + " weight" }),
                ]}
              >
                <Text style={{ typography: "titleMedium", fontWeight: "700" }}>
                  {formatWeight(plans[lift].weight)} {unit}
                </Text>
                <Icon source={EditIcon} size={15} tint={c.primary} />
              </TextButton>
            </Row>
          </Column>
        ))}
        <Button
          colors={{ containerColor: graphite.action, contentColor: graphite.ink }}
          modifiers={[fillMaxWidth(), defaultMinSize({ minHeight: 54 })]}
          onClick={onStart}
        >
          <Icon source={PlayIcon} size={20} />
          <Text style={{ typography: "titleMedium", fontWeight: "700" }}>Start workout {next}</Text>
        </Button>
      </Column>
    </Card>
  );
}

function PlanOptions({ onPlan }: PlanProps) {
  const c = useMaterialColors();

  return (
    <Panel>
      {[
        { path: "ai", name: "Plan with AI", icon: CoachIcon },
        { path: "new", name: "New routine", icon: AddIcon },
      ].map(({ path, name, icon }) => (
        <Row
          key={path}
          modifiers={[
            fillMaxWidth(),
            roundedClip(12),
            clickable(() => onPlan(path)),
            semantics({ contentDescription: name }),
            defaultMinSize({ minHeight: 48 }),
          ]}
          horizontalArrangement={{ spacedBy: 12 }}
          verticalAlignment="center"
        >
          <Column modifiers={[roundedClip(12), background(c.secondaryContainer), paddingAll(10)]}>
            <Icon source={icon} tint={c.primary} size={20} />
          </Column>
          <Column modifiers={[weight(1)]}>
            <SectionTitle>{name}</SectionTitle>
          </Column>
          <Icon source={ForwardIcon} tint={c.onSurfaceVariant} size={18} />
        </Row>
      ))}
    </Panel>
  );
}
