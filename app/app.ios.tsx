import { Host } from "@expo/ui";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Application } from "./src/shell/app-shell";
import { useAppState } from "./src/data/store";
import { Palette, palette } from "./src/native/controls";

export default function App() {
  const theme = useAppState((s) => s.settings.theme);
  const system = useColorScheme();
  const mode = theme === "system" ? (system ?? "light") : theme;
  const colors = palette(mode);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <Palette.Provider value={colors}>
          <StatusBar style={mode === "dark" ? "light" : "dark"} />
          <Host style={{ flex: 1 }} colorScheme={mode} seedColor={colors.primary}>
            <Application />
          </Host>
        </Palette.Provider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
