/* oxlint-disable shadcn/no-inline-styles -- This root hosts the React Native viewport outside the planner stylesheet. */
import { useColorScheme } from "react-native";
import { Application } from "../../../apps/android/src/shell/app-shell";
import { useAppState } from "../../../apps/android/src/data/store";
import { Palette, palette } from "./controls";

export default function TrainingApp() {
  const theme = useAppState((state) => state.settings.theme);
  const system = useColorScheme();
  const colors = palette(theme === "system" ? (system ?? "light") : theme);

  return (
    <Palette.Provider value={colors}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100dvh",
          background: colors.background,
          color: colors.onSurface,
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <header
          style={{
            width: "100%",
            maxWidth: 640,
            margin: "0 auto",
            padding: "14px 16px 0",
            boxSizing: "border-box",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            font: "600 14px system-ui",
          }}
        >
          Set &amp; Signal
          <a style={{ color: colors.primary }} href="/?planner=1#/home">
            Advanced planner ↗
          </a>
        </header>
        <Application />
      </div>
    </Palette.Provider>
  );
}
