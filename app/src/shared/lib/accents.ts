export const ACCENT_NAMES = [
  "lime",
  "sky",
  "orange",
  "violet",
  "pink",
  "red",
  "teal",
  "gold",
] as const;

export type Accent = (typeof ACCENT_NAMES)[number];
