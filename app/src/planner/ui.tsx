import type { ReactNode } from "react";
import { useState, useContext, createContext, useLayoutEffect } from "react";
import { TextInput, useNativeState } from "@expo/ui";
import type { AppState, Weekday } from "@/shared/lib/types";
import {
  Column,
  Row as Line,
  FlowRow,
  Text,
  Icon,
  Spacer,
  FilledTonalButton,
  useMaterialColors as useColors,
} from "../components/compose";
import {
  background,
  defaultMinSize,
  fillMaxWidth,
  padding,
  semantics,
  toggleable,
  weight,
  width,
  selectable,
} from "../components/layout";
import { roundedClip } from "../components/modifiers";
import { Page } from "../components/ui";
import { buttonColors } from "../components/palette";
import {
  AddIcon,
  CoachIcon,
  BackIcon,
  EditIcon,
  PlanIcon,
  PlayIcon,
  ForwardIcon,
} from "../components/icons";
import { DAY_NAMES, WEEK } from "./routine-draft";

export interface ScreenProps {
  state: AppState;
  go: (route: string) => void;
  save: (mutate: (state: AppState) => void, route?: string) => void;
  fail: (cause: unknown) => void;
  saveActive: (active: NonNullable<AppState["active"]>) => void;
}

export { useColors };

export { Panel as Card, Divider as Rule } from "../components/ui";

interface Content {
  children: ReactNode;
}

interface PageProps extends Content {
  go: ScreenProps["go"];
  dashboard?: boolean;
  wide?: boolean;
}

export function PlanPage({ go, children, wide, dashboard }: PageProps) {
  return (
    <Page wide={wide}>
      {!dashboard ? (
        <Row>
          <Button plain icon="back" onPress={() => go("plan")}>
            Back to plan
          </Button>
        </Row>
      ) : null}
      {children}
    </Page>
  );
}

const InRow = createContext(false);

interface RowProps extends Content {
  alignBottom?: boolean;
}

export function Row({ children, alignBottom }: RowProps) {
  return (
    <InRow.Provider value>
      {alignBottom ? (
        <Line
          modifiers={[fillMaxWidth()]}
          horizontalArrangement={{ spacedBy: 8 }}
          verticalAlignment="bottom"
        >
          {children}
        </Line>
      ) : (
        <FlowRow
          modifiers={[fillMaxWidth()]}
          horizontalArrangement={{ spacedBy: 8 }}
          verticalArrangement={{ spacedBy: 8 }}
        >
          {children}
        </FlowRow>
      )}
    </InRow.Provider>
  );
}

interface InlineProps extends Content {
  between?: boolean;
}

export function Inline({ children, between }: InlineProps) {
  return (
    <InRow.Provider value>
      <Line
        modifiers={[fillMaxWidth()]}
        horizontalArrangement={between ? "spaceBetween" : { spacedBy: 8 }}
        verticalAlignment="center"
      >
        {children}
      </Line>
    </InRow.Provider>
  );
}

export function Title({ children }: Content) {
  return (
    <Text style={{ typography: "titleLarge", fontSize: 20, fontWeight: "700" }}>{children}</Text>
  );
}

export function Info({ children }: Content) {
  const c = useColors();

  return (
    <Text color={c.onSurfaceVariant} style={{ fontSize: 15, lineHeight: 22 }}>
      {children}
    </Text>
  );
}

const icons = {
  add: AddIcon,
  ai: CoachIcon,
  back: BackIcon,
  edit: EditIcon,
  schedule: PlanIcon,
  play: PlayIcon,
  next: ForwardIcon,
};

interface ButtonProps extends Content {
  icon?: keyof typeof icons;
  plain?: boolean;
  grow?: boolean;
  onPress: () => void;
  primary?: boolean;
  selected?: boolean;
  label?: string;
  danger?: boolean;
  disabled?: boolean;
  check?: boolean;
}

export function Button({
  children,
  onPress,
  icon,
  plain = false,
  grow = false,
  primary = false,
  selected,
  label,
  danger = false,
  disabled = false,
  check,
}: ButtonProps) {
  const c = useColors();
  const inRow = useContext(InRow);

  const { fill, ink } = buttonColors(
    c,
    primary ? "filled" : plain ? "plain" : "neutral",
    check ?? selected,
  );

  const color = danger ? c.error : ink;

  const modifiers = [
    ...(!inRow ? [fillMaxWidth()] : grow ? [weight(1)] : []),
    defaultMinSize({ minHeight: 48, minWidth: check === undefined ? undefined : 68 }),
    ...(label ? [semantics({ contentDescription: label })] : []),
  ];

  const content = (
    <>
      {icon ? (
        <>
          <Icon source={icons[icon]} size={18} tint={color} />
          <Spacer modifiers={[width(7)]} />
        </>
      ) : null}
      <Text color={color} style={{ fontSize: 15, fontWeight: "600", textAlign: "center" }}>
        {children}
      </Text>
    </>
  );

  if (check !== undefined || (selected !== undefined && !disabled)) {
    const pad = plain ? 6 : 12;

    return (
      <Line
        horizontalArrangement="center"
        verticalAlignment="center"
        modifiers={[
          ...modifiers,
          roundedClip(12),
          background(fill),
          check !== undefined
            ? toggleable(check, onPress, { role: "checkbox", enabled: !disabled })
            : selectable(!!selected, onPress),
          padding(pad, 10, pad, 10),
        ]}
      >
        {content}
      </Line>
    );
  }

  return (
    <FilledTonalButton
      onClick={onPress}
      enabled={!disabled}
      colors={{ containerColor: fill, contentColor: color }}
      contentPadding={{ start: plain ? 6 : 12, end: plain ? 6 : 12, top: 10, bottom: 10 }}
      modifiers={modifiers}
    >
      {content}
    </FilledTonalButton>
  );
}

interface InputProps {
  label: string;
  value: string;
  set: (text: string) => void;
  number?: boolean;
  secure?: boolean;
  multi?: boolean;
  hint?: string;
  hideLabel?: boolean;
  disabled?: boolean;
  maxLength?: number;
  placeholder?: string;
}

export function Input({
  label,
  value,
  set,
  number = false,
  multi = false,
  secure = false,
  hint,
  hideLabel,
  disabled,
  maxLength,
  placeholder,
}: InputProps) {
  const c = useColors();
  const [editing, edit] = useState<string | null>(null);

  const inRow = useContext(InRow);
  const current = editing ?? value;
  const text = useNativeState(current);

  useLayoutEffect(() => {
    if (text.get() !== current) {
      text.set(current);
    }
  }, [text, current]);

  return (
    <Column
      resolvesChildPercentages
      verticalArrangement={{ spacedBy: 5 }}
      modifiers={inRow ? [weight(1), defaultMinSize({ minWidth: 60 })] : [fillMaxWidth()]}
    >
      {hideLabel ? null : (
        <Text color={c.onSurfaceVariant} style={{ fontSize: 13 }}>
          {hint ?? label}
        </Text>
      )}
      <TextInput
        accessibilityLabel={label}
        editable={!disabled}
        value={text}
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor={c.onSurfaceVariant}
        onBlur={() => edit(null)}
        onChangeText={(next) => {
          if (number) {
            if (!/^\d*([.,]\d*)?$/.test(next)) {
              text.set(current);

              return;
            }

            edit(next);
          }

          set(number ? next.replace(",", ".") : next);
        }}
        keyboardType={number ? "decimal-pad" : "default"}
        secureTextEntry={secure}
        multiline={multi}
        cursorColor={c.primary}
        textStyle={{ color: c.onSurface, fontSize: 16 }}
        style={{
          backgroundColor: c.surfaceContainerLow,
          borderColor: c.outlineVariant,
          borderWidth: 1,
          borderRadius: 10,
          padding: 10,
          height: multi ? 96 : 48,
          width: "100%",
        }}
      />
    </Column>
  );
}

interface DaysProps {
  days: Weekday[];
  change: (days: Weekday[]) => void;
  disabled?: boolean;
}

export function DayPicker({ days, change, disabled = false }: DaysProps) {
  const c = useColors();

  return (
    <Line modifiers={[fillMaxWidth()]} horizontalArrangement={{ spacedBy: 4 }}>
      {WEEK.map((day) => {
        const selected = days.includes(day);

        return (
          <Column
            key={day}
            horizontalAlignment="center"
            verticalArrangement="center"
            modifiers={[
              weight(1),
              defaultMinSize({ minHeight: 48 }),
              roundedClip(11),
              background(selected ? c.primary : c.surfaceContainerHighest),
              semantics({ contentDescription: "Repeat every " + DAY_NAMES[day] }),
              toggleable(
                selected,
                () => change(selected ? days.filter((d) => d !== day) : [...days, day]),
                { role: "checkbox", enabled: !disabled },
              ),
            ]}
          >
            <Text
              color={selected ? c.onPrimary : c.onSurface}
              style={{ fontSize: 13, fontWeight: "600" }}
            >
              {DAY_NAMES[day].slice(0, 2)}
            </Text>
          </Column>
        );
      })}
    </Line>
  );
}

export const fmt = (v: number) => String(Math.round(v * 100) / 100);

export function numeric(text: string, min = 0, max = 10000) {
  const value = Number(text.trim().replace(",", "."));

  if (!text.trim() || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Enter a number from ${min} to ${max}.`);
  }

  return value;
}
