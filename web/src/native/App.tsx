/* oxlint-disable shadcn/no-inline-styles -- React Native uses dynamic theme colors. */
import "./viewport.css";
import { View, Text, useColorScheme } from "react-native";
import { Application } from "../../../apps/android/src/shell/app-shell";
import { useAppState } from "../../../apps/android/src/data/store";
import { Palette, palette } from "./controls";

export default function TrainingApp() {
  const theme = useAppState((state) => state.settings.theme);
  const system = useColorScheme();
  const colors = palette(theme === "system" ? (system ?? "light") : theme);

  return (
    <Palette.Provider value={colors}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Text
          accessibilityRole="header"
          style={{
            width: "100%",
            maxWidth: 640,
            alignSelf: "center",
            paddingHorizontal: 16,
            paddingTop: 14,
            fontWeight: "600",
            fontSize: 14,
            color: colors.onSurface,
          }}
        >
          Set &amp; Signal
        </Text>
        <Application />
      </View>
    </Palette.Provider>
  );
}
