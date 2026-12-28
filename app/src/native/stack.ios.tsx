import { Children, isValidElement, type ReactNode } from "react";
import * as swift from "@expo/ui/swift-ui/modifiers";
import { useWindowDimensions } from "react-native";
import { ProgressView } from "@expo/ui/swift-ui";
import { Button, Column, Row, Spacer, Text } from "@expo/ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  accessibilityValue,
  background,
  fixedSize,
  frame,
  opacity,
  padding,
  tint,
  type ModifierConfig,
} from "@expo/ui/swift-ui/modifiers";
import type { LabelProps, StackProps, ProgressProps } from "./stack-types";
import type { FrameStyle } from "./modifiers";

export function Label({ heading, ...props }: LabelProps) {
  const modifiers = [fixedSize({ horizontal: false, vertical: true })];

  if (heading) {
    modifiers.push(accessibilityAddTraits(["isHeader"]));
  }

  return <Text {...props} modifiers={modifiers} />;
}

function layout(s: FrameStyle) {
  const mods: ModifierConfig[] = [];
  const width = s.width === "100%" ? undefined : s.width;

  const center =
    s.alignItems === "center" && (s.flexDirection !== "row" || s.justifyContent === "center");

  if (
    s.padding ||
    s.paddingHorizontal ||
    s.paddingVertical ||
    s.paddingTop ||
    s.paddingLeft ||
    s.paddingRight ||
    s.paddingBottom
  ) {
    mods.push(
      padding({
        top: s.paddingTop ?? s.paddingVertical ?? s.padding,
        bottom: s.paddingBottom ?? s.paddingVertical ?? s.padding,
        leading: s.paddingLeft ?? s.paddingHorizontal ?? s.padding,
        trailing: s.paddingRight ?? s.paddingHorizontal ?? s.padding,
      }),
    );
  }

  if (width !== undefined || s.height !== undefined) {
    mods.push(frame({ width, height: s.height }));
  }

  if (
    s.flex ||
    s.alignSelf === "stretch" ||
    s.width === "100%" ||
    s.minWidth ||
    s.maxWidth ||
    s.minHeight
  ) {
    mods.push(
      frame({
        minWidth: s.minWidth,
        minHeight: s.minHeight,
        maxWidth:
          s.maxWidth ??
          (s.flex || s.alignSelf === "stretch" || s.width === "100%" ? Infinity : undefined),
        maxHeight: s.flex && s.minHeight === 0 ? Infinity : undefined,
        alignment: center ? "center" : "leading",
      }),
    );
  }

  if (s.backgroundColor) {
    mods.push(background(s.backgroundColor));
  }

  if (s.borderRadius) {
    mods.push(swift.clipShape("roundedRectangle", s.borderRadius));
  }

  if (s.opacity !== undefined) {
    mods.push(opacity(s.opacity));
  }

  return mods;
}

function split(children: ReactNode) {
  return Children.toArray(children).flatMap<ReactNode>((child, i) =>
    i && isValidElement(child) ? [<Spacer key={"gap" + child.key} flexible />, child] : [child],
  );
}

// SwiftUI stacks do not wrap. Group the flow into short rows at large text
// sizes and on compact phones. Fixed grids (weekdays, sets) use a plain Row.
function Flow({ style, children }: StackProps) {
  const { width, fontScale } = useWindowDimensions();
  const items = Children.toArray(children);
  const count = Math.max(1, Math.floor((Math.min(width, 672) - 64) / (106 * fontScale)));
  const rows: ReactNode[] = [];

  for (let i = 0; i < items.length; i += count) {
    const slice = items.slice(i, i + count);
    rows.push(
      <Row key={i} alignment="center" spacing={style.gap ?? 0}>
        {style.justifyContent === "space-between" ? split(slice) : slice}
      </Row>,
    );
  }

  return (
    <Column spacing={style.rowGap ?? 6} modifiers={layout(style)}>
      {rows}
    </Column>
  );
}

export function Stack({
  style,
  press,
  children,
  disabled,
  label,
  selected,
  checked,
  testID,
}: StackProps) {
  const { alignItems, justifyContent } = style;
  const modifiers = layout(style);
  const traits: ModifierConfig[] = [];

  if (label) {
    traits.push(accessibilityLabel(label));
  }

  if (selected) {
    traits.push(accessibilityAddTraits(["isSelected"]));
  }

  if (checked !== undefined) {
    traits.push(accessibilityAddTraits(["isToggle"]), accessibilityValue(checked ? "On" : "Off"));
  }

  if (press) {
    modifiers.push(swift.contentShape(swift.shapes.rectangle()));
  } else {
    modifiers.push(...traits);
  }

  if (style.flexWrap === "wrap") {
    return <Flow style={style}>{children}</Flow>;
  }

  const Container = style.flexDirection === "row" ? Row : Column;

  const inner = (
    <Container
      alignment={alignItems === "center" ? "center" : alignItems === "flex-end" ? "end" : "start"}
      spacing={style.gap ?? 0}
      testID={press ? undefined : testID}
      modifiers={modifiers}
    >
      {justifyContent === "space-between" ? split(children) : children}
    </Container>
  );

  return press ? (
    <Button variant="text" disabled={disabled} onPress={press} modifiers={traits} testID={testID}>
      {inner}
    </Button>
  ) : (
    inner
  );
}

export function Progress({ value, color }: ProgressProps) {
  return <ProgressView value={value} modifiers={[tint(color), frame({ maxWidth: Infinity })]} />;
}
