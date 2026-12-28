import {
  ArrowLeft,
  CalendarDays,
  ChartNoAxesCombined,
  Dumbbell,
  EllipsisVertical,
  History,
  Settings,
} from "lucide-react";

const icons = {
  fitness_center: Dumbbell,
  calendar_month: CalendarDays,
  history: History,
  monitoring: ChartNoAxesCombined,
  settings: Settings,
  more_vert: EllipsisVertical,
  arrow_back: ArrowLeft,
};

export type SymbolName = keyof typeof icons;

interface GlyphProps {
  name: SymbolName;
  color?: string;
  label?: string;
}

export function Glyph({ name, color, label }: GlyphProps) {
  const SymbolIcon = icons[name];

  return <SymbolIcon size={21} color={color} aria-hidden={!label} aria-label={label} />;
}
