import { expect, it } from "vitest";
import { graphite, palette } from "../src/components/palette";
import { initialState } from "../src/domain/workout";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function checkContrast(foreground: string, background: string) {
  const a = luminance(foreground);
  const b = luminance(background);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  expect(ratio, foreground + " on " + background).toBeGreaterThanOrEqual(4.5);
}

it("opens new profiles in graphite with a legible start action", () => {
  expect(initialState("lb").settings.theme).toBe("dark");
  checkContrast(graphite.ink, graphite.action);
  checkContrast(graphite.text, graphite.surface);
  checkContrast(graphite.muted, graphite.surface);
  checkContrast(graphite.accent, graphite.surface);
});

it.each(["dark", "light"])("keeps loads, targets and set results readable in %s mode", (mode) => {
  const c = palette(mode);

  checkContrast(c.onPrimary, c.primary);
  checkContrast(c.primary, c.background);
  checkContrast(c.primary, c.surfaceContainerLow);
  checkContrast(c.onSurfaceVariant, c.surfaceContainerLow);
  checkContrast(c.onSurface, c.surfaceContainerHighest);
  checkContrast(c.onPrimaryContainer, c.primaryContainer);
  checkContrast(c.onErrorContainer, c.errorContainer);
});
