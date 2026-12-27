import PlanIcon from "@expo/material-symbols/calendar_month.xml";
import TrainIcon from "@expo/material-symbols/fitness_center.xml";
import HistoryIcon from "@expo/material-symbols/history.xml";
import ProgressIcon from "@expo/material-symbols/monitoring.xml";
import SettingsIcon from "@expo/material-symbols/settings.xml";
import {
  Icon,
  NavigationBar,
  NavigationBarItem,
  Text,
  useMaterialColors,
} from "@expo/ui/jetpack-compose";
import { useWindowDimensions } from "react-native";
import type { Tab } from "./types";

interface AppNavigationProps {
  tab: Tab;
  setTab: (tab: Tab) => void;
  setSelectedId: (id: string | null) => void;
}

const icons = {
  Plan: PlanIcon,
  Train: TrainIcon,
  History: HistoryIcon,
  Progress: ProgressIcon,
  Settings: SettingsIcon,
};

const tabs: Tab[] = ["Train", "Plan", "History", "Progress", "Settings"];

export function AppNavigation({ tab, setTab, setSelectedId }: AppNavigationProps) {
  const c = useMaterialColors();
  const { width, fontScale } = useWindowDimensions();
  // Allow for Material's 4 dp gaps and a little space on both sides.
  // Progress needs just over 4 em at labelMedium (12 sp).
  const itemWidth = (width - 4 * (tabs.length - 1)) / tabs.length;
  const fontSize = Math.min(12, (itemWidth - 10) / (4.25 * fontScale));

  return (
    <NavigationBar containerColor={c.surfaceContainerLow}>
      {tabs.map((t) => (
        <NavigationBarItem
          key={t}
          selected={tab === t}
          onClick={() => {
            setTab(t);
            setSelectedId(null);
          }}
        >
          <NavigationBarItem.Icon>
            <Icon source={icons[t]} />
          </NavigationBarItem.Icon>
          <NavigationBarItem.Label>
            <Text
              style={{ typography: "labelMedium", fontSize }}
              maxLines={1}
              softWrap={false}
              overflow="ellipsis"
            >
              {t}
            </Text>
          </NavigationBarItem.Label>
        </NavigationBarItem>
      ))}
    </NavigationBar>
  );
}
