import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronRight,
  Pencil,
  Play,
  Plus,
  Sparkles,
  CalendarDays,
  ChartNoAxesCombined,
  Dumbbell,
  EllipsisVertical,
  History,
  Settings,
} from "lucide-react";

const icons = {
  fitness_center: Dumbbell,
  add: Plus,
  stars_2: Sparkles,
  swap_horiz: ArrowLeftRight,
  edit: Pencil,
  play_arrow: Play,
  chevron_right: ChevronRight,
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
  size?: number;
}

export function Glyph({ name, color, label, size = 21 }: GlyphProps) {
  const SymbolIcon = icons[name];

  return <SymbolIcon size={size} color={color} aria-hidden={!label} aria-label={label} />;
}
