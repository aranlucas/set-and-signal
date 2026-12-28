import { Column, LinearProgressIndicator, Text } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { createCustomNotification, type CustomNotificationEnvironment } from "expo-widgets";

export type WorkoutNotificationProps = {
  title: string;
  status: string;
  /** 0–1 share of logged sets. */
  progress: number;
};

// Runs in expo-widgets' own runtime: no imports, hooks, or outer constants.
const WorkoutNotificationLayout = (
  props: WorkoutNotificationProps,
  env: CustomNotificationEnvironment,
) => {
  "widget";
  const text = env.colorScheme === "dark" ? "#F8F7F5" : "#212226";
  const muted = env.colorScheme === "dark" ? "#B8B9C0" : "#5B5C62";
  const accent = env.colorScheme === "dark" ? "#FF934F" : "#A53E06";

  return {
    collapsed: (
      <Column modifiers={[fillMaxWidth()]}>
        <Text color={text} style={{ typography: "titleSmall", fontWeight: "600" }}>
          {props.title}
        </Text>
        <Text color={muted} style={{ typography: "bodySmall" }}>
          {props.status}
        </Text>
      </Column>
    ),
    expanded: (
      <Column modifiers={[fillMaxWidth()]} verticalArrangement={{ spacedBy: 6 }}>
        <Text color={text} style={{ typography: "titleSmall", fontWeight: "600" }}>
          {props.title}
        </Text>
        <Text color={muted} style={{ typography: "bodySmall" }}>
          {props.status}
        </Text>
        <LinearProgressIndicator
          progress={props.progress}
          color={accent}
          trackColor={env.colorScheme === "dark" ? "#3E4046" : "#DDDDDF"}
          modifiers={[fillMaxWidth()]}
        />
      </Column>
    ),
  };
};

export const WorkoutNotification = createCustomNotification(
  "WorkoutNotification",
  WorkoutNotificationLayout,
);
