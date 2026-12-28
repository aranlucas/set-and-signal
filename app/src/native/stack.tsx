/* oxlint-disable shadcn/no-inline-styles -- Expo UI translates these dynamic styles via React Native Web. */
import { useCallback } from "react";
import { Button, Column, Row, Text } from "@expo/ui";
import type { LabelProps, StackProps, ProgressProps } from "./stack-types";

export function Label({ heading, ...props }: LabelProps) {
  const text = <Text {...props} />;

  return heading ? (
    <div role="heading" aria-level={2}>
      {text}
    </div>
  ) : (
    text
  );
}

// Expo UI 58's web Button drops ARIA props. Attach the accessible name and
// state to its existing focus target, without creating a second button.
function Action({
  children,
  style,
  label,
  selected,
  checked,
  role,
  press,
  disabled,
  testID,
}: StackProps) {
  const semantics = useCallback(
    (content: HTMLSpanElement | null) => {
      const button = content?.parentElement;

      if (!button) {
        return;
      }

      button.setAttribute("role", role ?? "button");

      for (const [name, value] of Object.entries({
        "aria-label": label,
        "aria-checked": checked,
        "aria-pressed": selected,
      })) {
        if (value === undefined) {
          button.removeAttribute(name);
        } else {
          button.setAttribute(name, String(value));
        }
      }
    },
    [role, label, checked, selected],
  );

  const box = {
    height: undefined,
    paddingHorizontal: style.padding ?? 0,
    alignItems: "stretch",
    justifyContent: "flex-start",
    ...style,
  } as const;

  return (
    <Button onPress={press} variant="text" disabled={disabled} testID={testID} style={box}>
      <span ref={semantics} title={label} style={{ display: "contents" }}>
        {children}
      </span>
    </Button>
  );
}

export function Stack(props: StackProps) {
  const { style, children, testID, label, live, navigation } = props;

  if (props.press) {
    return <Action {...props} />;
  }

  const Container = style.flexDirection === "row" ? Row : Column;

  const layout = {
    alignSelf: "auto",
    alignItems: "stretch",
    ...style,
  } as const;

  const view = (
    <Container style={layout} testID={testID}>
      {children}
    </Container>
  );

  if (navigation) {
    return <nav aria-label="Training">{view}</nav>;
  }

  if (live) {
    return <div role="status">{view}</div>;
  }

  if (label) {
    return (
      <div role="group" aria-label={label}>
        {view}
      </div>
    );
  }

  return view;
}

export function Progress({ value, color, track }: ProgressProps) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(100 * value)}
    >
      <Column style={{ height: 6, borderRadius: 6, backgroundColor: track }}>
        <Column
          style={{
            height: 6,
            borderRadius: 6,
            backgroundColor: color,
            width: `${Math.min(100, 100 * value)}%`,
          }}
        />
      </Column>
    </div>
  );
}
