import { Icon, type IconName } from "@expo/ui";

const symbols = {
  fitness_center: "dumbbell.fill",
  add: "plus",
  stars_2: "sparkles",
  swap_horiz: "arrow.left.arrow.right",
  edit: "pencil",
  play_arrow: "play.fill",
  chevron_right: "chevron.right",
  calendar_month: "calendar",
  history: "clock.arrow.circlepath",
  monitoring: "chart.xyaxis.line",
  settings: "gearshape",
  more_vert: "ellipsis",
  arrow_back: "arrow.left",
} satisfies Record<string, IconName>;

export type SymbolName = keyof typeof symbols;

interface GlyphProps {
  name: SymbolName;
  color?: string;
  label?: string;
  size?: number;
}

export function Glyph({ name, color, label, size = 21 }: GlyphProps) {
  return <Icon name={symbols[name]} size={size} color={color} accessibilityLabel={label} />;
}
