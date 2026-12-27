import * as native from "react-native";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppNavigation } from "../src/shell/app-navigation";
import { cleanup, render, text } from "./support/native-renderer";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each([
  { width: 320, fontScale: 1, minSize: 11 },
  { width: 320, fontScale: 2, minSize: 11 },
  { width: 411, fontScale: 2, minSize: 16 },
  { width: 600, fontScale: 2, minSize: 24 },
])("fits full tab labels at $width dp and $fontScale× text", ({ width, fontScale, minSize }) => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(native, "useWindowDimensions").mockReturnValue({
    width,
    height: 800,
    scale: 2.625,
    fontScale,
  });
  const root = render(<AppNavigation tab="Train" setTab={vi.fn()} setSelectedId={vi.fn()} />);
  const labels = root.container.queryAll((node) => node.type === "Text");
  expect(labels.map(text)).toEqual(["Train", "Plan", "History", "Progress", "Settings"]);

  // At 200% on Android, Settings spans ~250 px at 63 px type and Progress
  // must share the bar with four other tabs. Budget 4.2 em for the longer word plus edge space.
  const style = z.object({
    typography: z.literal("labelMedium"),
    fontSize: z.number().default(12),
  });

  for (const label of labels) {
    const size = style.parse(label.props.style).fontSize * fontScale;
    expect(size).toBeGreaterThanOrEqual(minSize);
    expect(size).toBeLessThanOrEqual(12 * fontScale);
    expect(size * 4.2 + 8).toBeLessThanOrEqual(width / 5);
  }
});
