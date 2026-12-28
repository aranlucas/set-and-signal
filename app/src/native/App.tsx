import { Host } from "@expo/ui";
import { useLayoutEffect } from "react";
import "./viewport.css";
import { useColorScheme } from "react-native";
import { Application } from "../shell/app-shell";
import { useAppState } from "../data/store";
import { Palette, palette } from "./controls";

export default function TrainingApp() {
  const theme = useAppState((state) => state.settings.theme);
  const system = useColorScheme();
  const mode = theme === "system" ? (system ?? "light") : theme;
  const colors = palette(mode);
  useLayoutEffect(() => {
    document.documentElement.style.colorScheme = mode;
    document.body.style.backgroundColor = colors.background;
    // Expo UI mounts sheets under body, outside the themed Host.
    document.body.style.setProperty("--expo-ui-foreground", colors.onSurface);
    document.body.style.setProperty("--expo-ui-primary-500", colors.primary);
    document.body.style.setProperty("--expo-ui-gray-300", colors.outline);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", colors.background);
  }, [colors, mode]);

  return (
    <Palette.Provider value={colors}>
      <Host colorScheme={mode} seedColor={colors.primary} ignoreSafeArea="all">
        <Application />
      </Host>
    </Palette.Provider>
  );
}
