// Expo UI uses these roles directly in Compose and through the universal Host
// on iOS and web. The same graphite header anchors both appearances.
export const graphite = {
  surface: "#292a2e",
  text: "#faf9f7",
  muted: "#d0cfcf",
  accent: "#ff944d",
  action: "#ff863c",
  ink: "#251508",
} as const;

const light = {
  background: "#f3f3f4",
  primary: "#a53e06",
  onPrimary: "#ffffff",
  primaryContainer: "#ffeadb",
  onPrimaryContainer: "#7f3009",
  secondaryContainer: "#eeedef",
  onSecondaryContainer: "#232428",
  surface: "#ffffff",
  surfaceContainer: "#f5f5f6",
  surfaceContainerLow: "#ffffff",
  surfaceContainerHigh: "#f1f1f3",
  surfaceContainerHighest: "#ececef",
  onSurface: "#212226",
  onSurfaceVariant: "#5b5c62",
  outline: "#797a81",
  outlineVariant: "#dddddf",
  error: "#b42332",
  errorContainer: "#ffe1e3",
  onErrorContainer: "#8f1020",
} as const;

const dark = {
  background: "#151619",
  primary: "#ff934f",
  onPrimary: graphite.ink,
  primaryContainer: "#493122",
  onPrimaryContainer: "#ffbc8f",
  secondaryContainer: "#323338",
  onSecondaryContainer: "#f7f6f4",
  surface: "#202125",
  surfaceContainer: "#292a2e",
  surfaceContainerLow: "#202125",
  surfaceContainerHigh: "#2c2d32",
  surfaceContainerHighest: "#323338",
  onSurface: "#f8f7f5",
  onSurfaceVariant: "#b8b9c0",
  outline: "#8c8d94",
  outlineVariant: "#3e4046",
  error: "#ff9d9f",
  errorContainer: "#5c252e",
  onErrorContainer: "#ffd7d9",
} as const;

export const palette = (theme: string) => (theme === "dark" ? dark : light);

type ButtonKind = "filled" | "plain" | "tonal" | "tab" | "choice" | "neutral";

// Use the same emphasis for the same action in the 5×5 and custom planners.
export function buttonColors(
  c: Record<keyof typeof dark, string>,
  kind: ButtonKind,
  selected = false,
) {
  if (kind === "tab") {
    return selected
      ? { fill: c.secondaryContainer, ink: c.primary }
      : { fill: "transparent", ink: c.onSurfaceVariant };
  }

  if (kind === "filled" || (kind === "tonal" && selected)) {
    return { fill: c.primary, ink: c.onPrimary };
  }

  if (selected) {
    return { fill: c.primaryContainer, ink: c.onPrimaryContainer };
  }

  if (kind === "plain") {
    return { fill: "transparent", ink: c.primary };
  }

  return {
    fill: kind === "neutral" ? c.secondaryContainer : c.surfaceContainerHighest,
    ink: c.onSurface,
  };
}
