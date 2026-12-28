/* oxlint-disable shadcn/no-inline-styles -- Native glyphs inherit the current button color. */
import { Text } from "react-native";

const symbols = {
  fitness_center: "↔",
  calendar_month: "▦",
  history: "↶",
  monitoring: "↗",
  settings: "⚙",
  more_vert: "⋯",
  arrow_back: "←",
};

export type SymbolName = keyof typeof symbols;

interface GlyphProps {
  name: SymbolName;
  color?: string;
  label?: string;
}

export function Glyph({ name, color, label }: GlyphProps) {
  return (
    <Text accessibilityLabel={label} style={{ color, fontSize: 21 }}>
      {symbols[name]}
    </Text>
  );
}
