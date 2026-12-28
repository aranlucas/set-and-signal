import type { ReactNode } from "react";
import type { UniversalTextStyle } from "@expo/ui";
import type { FrameStyle, Modifier } from "./modifiers";

export interface StackProps extends Modifier {
  children?: ReactNode;
  style: FrameStyle;
  navigation?: boolean;
  live?: boolean;
}

export interface LabelProps {
  heading?: boolean;
  children: string;
  textStyle: UniversalTextStyle;
  numberOfLines?: number;
}

export interface ProgressProps {
  value: number;
  color: string;
  track: string;
}
