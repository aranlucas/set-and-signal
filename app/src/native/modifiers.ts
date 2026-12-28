import type { UniversalStyle } from "@expo/ui";

export interface FrameStyle extends UniversalStyle {
  padding?: number;
  paddingHorizontal?: number;
  paddingVertical?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  width?: number | "100%";
  height?: number;
  borderRadius?: number;
  flex?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  alignSelf?: "stretch" | "center";
  alignItems?: "flex-start" | "center" | "flex-end" | "stretch";
  justifyContent?: "flex-start" | "space-between" | "center" | "flex-end";
  flexDirection?: "column" | "row";
  flexWrap?: "wrap";
  gap?: number;
  rowGap?: number;
  overflow?: "hidden";
}

export interface Modifier {
  style?: FrameStyle;
  selected?: boolean;
  role?: "checkbox" | "switch" | "group";
  disabled?: boolean;
  testID?: string;
  press?: () => void;
  label?: string;
  checked?: boolean;
}

export const background = (backgroundColor: string) => ({ style: { backgroundColor } });
export const fillMaxSize = () => ({ style: { flex: 1, minHeight: 0 } });
export const fillMaxWidth = () => ({ style: { alignSelf: "stretch" } });
export const paddingAll = (padding: number) => ({ style: { padding } });

export const padding = (
  paddingLeft: number,
  paddingTop: number,
  paddingRight: number,
  paddingBottom: number,
) => ({ style: { paddingLeft, paddingTop, paddingRight, paddingBottom } });

export const weight = (flex: number) => ({ style: { flex, minWidth: 0 } });
export const height = (value: number) => ({ style: { height: value } });
export const width = (value: number) => ({ style: { width: value } });
export const size = (value: number) => ({ style: { width: value, height: value } });
export const defaultMinSize = (style: FrameStyle) => ({ style });
const corners = { RoundedCorner: (radius: number) => radius };

// oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- Expo UI requires this exact modifier namespace.
export { corners as Shapes };

export const clip = (borderRadius: number) => ({ style: { borderRadius, overflow: "hidden" } });
export const clickable = (press: () => void) => ({ press });
export const selectable = (selected: boolean, press: () => void) => ({ selected, press });

interface ToggleOptions {
  role?: "switch" | "checkbox";
  enabled?: boolean;
}

export const toggleable = (
  checked: boolean,
  press: () => void,
  options?: ToggleOptions,
): Modifier => ({
  checked,
  press,
  role: options?.role ?? "switch",
  disabled: options?.enabled === false,
});

export const testID = (id: string) => ({ testID: id });

interface Description {
  contentDescription: string;
}

export const semantics = ({ contentDescription: label }: Description) => ({
  label,
});

// Expo UI sheets already own the scroll container on iOS and web.
export const verticalScroll = () => ({});
export const selectableGroup = () => ({ role: "group" });
