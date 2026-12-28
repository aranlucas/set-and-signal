import { useLayoutEffect } from "react";
import { useColorScheme } from "react-native";
import { graphite, palette } from "./src/components/palette";
import { StatusBar } from "expo-status-bar";
import { Host } from "@expo/ui/jetpack-compose";
import { Application } from "./src/shell/app-shell";
import { useAppState, useStorageStatus } from "./src/data/store";
import { perfCommitted } from "./src/perf";

export default function App() {
  const theme = useAppState((state) => state.settings.theme);
  const system = useColorScheme();
  const mode = theme === "system" ? (system ?? "light") : theme;

  return (
    <Host
      style={{ flex: 1 }}
      seedColor={graphite.action}
      colorScheme={mode}
      colorOverrides={palette(mode)}
    >
      <StatusBar style={theme === "dark" ? "light" : theme === "light" ? "dark" : "auto"} />
      <Application />
      {process.env.EXPO_PUBLIC_FIVEFOLD_PERF === "1" ? <PerfObserver /> : null}
    </Host>
  );
}

// The static gate above removes this root observer from normal builds.
function PerfObserver() {
  const state = useAppState((snapshot) => snapshot);
  const ready = useStorageStatus("ready");
  useLayoutEffect(() => perfCommitted(state, ready), [state, ready]);

  return null;
}
