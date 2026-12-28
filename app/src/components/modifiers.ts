import * as modifierExports from "./layout";

export function roundedClip(radius: number) {
  return modifierExports.clip(modifierExports.Shapes.RoundedCorner(radius));
}
