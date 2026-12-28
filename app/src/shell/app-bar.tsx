import { browserAccount } from "../data/account-session";
import { BackIcon, TrainIcon } from "../components/icons";
import { useWindowDimensions } from "react-native";
import {
  Button,
  Icon,
  IconButton,
  Row,
  Text,
  TextButton,
  TopAppBar,
  useMaterialColors,
} from "../components/compose";
import { fillMaxWidth, padding } from "../components/layout";
import { useAppState } from "../data/store";
import { undoLoggedSet } from "../data/actions";
import type { UndoSet } from "../domain/commands";
import { loggedSets, type WorkoutKind } from "../domain/workout";
import type { Tab } from "./types";

interface AppBarProps {
  tab: Tab;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  setTab: (tab: Tab) => void;
  undo: UndoSet | null;
  setUndo: (undo: UndoSet | null) => void;
  finish: () => void;
  topNavigation: boolean;
  planner: boolean;
}

export function AppBar({
  tab,
  selectedId,
  setSelectedId,
  setTab,
  undo,
  setUndo,
  finish,
  topNavigation,
  planner,
}: AppBarProps) {
  const c = useMaterialColors();
  const activeId = useAppState((s) => s.active?.id);
  const kind = useAppState((s) => s.active?.kind);
  const canFinish = useAppState((s) => s.active !== null && loggedSets(s.active) > 0);

  const selected = useAppState(
    (s) => selectedId !== null && s.history.some((session) => session.id === selectedId),
  );

  const active = activeId !== undefined;

  const { width, fontScale } = useWindowDimensions();
  // Reserve room for both actions so logging a set doesn't move the title.
  const stackActions = width / fontScale < 300;

  const home = !active && tab === "Train";

  if ((home && topNavigation) || (planner && !active)) {
    return null;
  }

  const workoutActions =
    active && tab === "Train" ? (
      <>
        {undo?.sessionId === activeId ? (
          <TextButton
            onClick={() => {
              if (undoLoggedSet(undo)) {
                setUndo(null);
              }
            }}
          >
            <Text>Undo</Text>
          </TextButton>
        ) : null}
        <Button
          onClick={finish}
          enabled={canFinish}
          // Filled actions need the app bar's 16 dp edge, not the 4 dp icon inset.
          modifiers={browserAccount ? [] : [padding(0, 0, 12, 0)]}
        >
          <Text>Finish</Text>
        </Button>
      </>
    ) : null;

  return (
    <>
      <TopAppBar
        key={`${selectedId ?? "root"}-${tab}-${active ? "active" : "idle"}`}
        colors={{ containerColor: c.background }}
      >
        <TopAppBar.Title>
          <Row horizontalArrangement={{ spacedBy: 10 }} verticalAlignment="center">
            {home ? <Icon source={TrainIcon} tint={c.primary} size={26} /> : null}
            <Text style={{ typography: "titleLarge", fontWeight: "700" }}>
              {appBarTitle(tab, selected, kind)}
            </Text>
          </Row>
        </TopAppBar.Title>
        {selected ? (
          <TopAppBar.NavigationIcon>
            <IconButton onClick={() => setSelectedId(null)}>
              <Icon source={BackIcon} contentDescription="Back to history" />
            </IconButton>
          </TopAppBar.NavigationIcon>
        ) : null}
        {workoutActions && !stackActions ? (
          <TopAppBar.Actions>{workoutActions}</TopAppBar.Actions>
        ) : null}
        {active && tab !== "Train" ? (
          <TopAppBar.Actions>
            <TextButton
              onClick={() => {
                setTab("Train");
                setSelectedId(null);
              }}
            >
              <Text>Resume</Text>
            </TextButton>
          </TopAppBar.Actions>
        ) : null}
      </TopAppBar>
      {workoutActions && stackActions ? (
        <Row
          modifiers={[fillMaxWidth(), padding(0, 0, 4, 0)]}
          horizontalArrangement="end"
          verticalAlignment="center"
        >
          {workoutActions}
        </Row>
      ) : null}
    </>
  );
}

function appBarTitle(tab: Tab, selected: boolean, kind: WorkoutKind | undefined) {
  if (selected) {
    return "Details";
  }

  if (tab === "Train") {
    return kind ? `Workout ${kind}` : "Set & Signal";
  }

  return tab;
}
