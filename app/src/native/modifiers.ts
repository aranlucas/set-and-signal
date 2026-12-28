import type { ViewStyle } from "react-native";

export interface Modifier {
  style?: ViewStyle;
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
export const defaultMinSize = (style: ViewStyle) => ({ style });
const corners = { RoundedCorner: (radius: number) => radius };

// oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- Expo UI requires this exact modifier namespace.
export { corners as Shapes };

export const clip = (borderRadius: number) => ({ style: { borderRadius, overflow: "hidden" } });
export const clickable = (press: () => void) => ({ press });
export const toggleable = (checked: boolean, press: () => void) => ({ checked, press });

interface Description {
  contentDescription: string;
}

export const semantics = ({ contentDescription: label }: Description) => ({
  label,
});

export const verticalScroll = () => ({ style: { overflow: "scroll" } });
export const selectableGroup = () => ({ role: "group" });
