/* oxlint-disable shadcn/no-inline-styles -- React Native layout uses style arrays and dynamic Material colors. */
/* oxlint-disable react/only-export-components -- The platform module mirrors the Expo UI compound components and hooks. */
import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useEffect,
  useImperativeHandle,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import {
  BottomSheet,
  ScrollView,
  TextInput,
  type ObservableState,
  type UniversalTextStyle,
} from "@expo/ui";
import { Platform, useWindowDimensions } from "react-native";
import { Stack, Label, Progress } from "./stack";
import { Glyph, type SymbolName } from "./glyph";
import type { Modifier, FrameStyle } from "./modifiers";

import { buttonColors, palette } from "../components/palette";
import { WIDE_SCREEN, TRAIN_WIDTH } from "../components/dimensions";

export { useNativeState } from "@expo/ui";

export { palette };

export const Palette = createContext(palette("light"));
export const useMaterialColors = () => useContext(Palette);

const Ink = createContext<string | undefined>(undefined);

type Arrangement = "center" | "spaceBetween" | "start" | "end" | { spacedBy: number };

function gap(value: Arrangement | undefined, fallback: number) {
  if (
    !value ||
    value === "center" ||
    value === "spaceBetween" ||
    value === "start" ||
    value === "end"
  ) {
    return fallback;
  }

  return value.spacedBy;
}

interface Props {
  children?: ReactNode;
  modifiers?: Modifier[];
  colors?: {
    containerColor?: string;
    contentColor?: string;
    disabledContainerColor?: string;
    disabledContentColor?: string;
  };
  contentPadding?: { start: number; end: number; top: number; bottom: number };
  horizontalArrangement?: Arrangement;
  verticalArrangement?: Arrangement;
  horizontalAlignment?: string;
  verticalAlignment?: string;
  selected?: boolean;
  onClick?: () => void;
  enabled?: boolean;
}

function layout(props: Props, row = false): FrameStyle {
  const arrangement = row ? props.horizontalArrangement : props.verticalArrangement;
  const alignment = row ? props.verticalAlignment : props.horizontalAlignment;

  return {
    flexDirection: row ? "row" : "column",
    gap: gap(arrangement, 0),
    justifyContent:
      arrangement === "spaceBetween"
        ? "space-between"
        : arrangement === "center"
          ? "center"
          : "flex-start",
    alignItems:
      alignment === "center"
        ? "center"
        : alignment === "end" || alignment === "bottom"
          ? "flex-end"
          : "stretch",
  };
}

interface FrameProps {
  options: Props;
  base: FrameStyle;
}

function Frame({ options: props, base }: FrameProps) {
  const mods = props.modifiers ?? [];
  const attributes: Modifier = {};
  const style = { ...base };

  for (const mod of mods) {
    Object.assign(attributes, mod);
    Object.assign(style, mod.style);
  }

  return (
    <Stack {...attributes} style={style}>
      {props.children}
    </Stack>
  );
}

export function Column(props: Props) {
  return <Frame options={props} base={layout(props)} />;
}

export function Row(props: Props) {
  return <Frame options={props} base={layout(props, true)} />;
}

export function FlowRow(props: Props) {
  return (
    <Frame
      options={props}
      base={{ ...layout(props, true), flexWrap: "wrap", rowGap: gap(props.verticalArrangement, 6) }}
    />
  );
}

export function Card(props: Props) {
  return (
    <Frame
      options={props}
      base={{ backgroundColor: props.colors?.containerColor, borderRadius: 16 }}
    />
  );
}

export const Spacer = Column;

interface DividerProps {
  color: string;
}

export function HorizontalDivider({ color }: DividerProps) {
  return <Stack style={{ height: 1, alignSelf: "stretch", backgroundColor: color }} />;
}

interface ProgressProps {
  progress: number;
}

export function LinearProgressIndicator({ progress }: ProgressProps) {
  const c = useMaterialColors();

  return <Progress value={progress} color={c.primary} track={c.surfaceContainerHighest} />;
}

const sizes = new Map(
  Object.entries({
    headlineSmall: 26,
    headlineMedium: 29,
    titleLarge: 22,
    titleMedium: 17,
    titleSmall: 15,
    bodyMedium: 14,
    labelLarge: 14,
    labelMedium: 13,
    labelSmall: 12,
  }),
);

interface TextProps extends Props {
  color?: string;
  style?: {
    textAlign?: "center" | "right" | "left";
    fontSize?: number;
    fontWeight?: UniversalTextStyle["fontWeight"];
    typography?: string;
    letterSpacing?: number;
    lineHeight?: number;
  };
  maxLines?: number;
}

export function Text({ style, color, children, maxLines }: TextProps) {
  const c = useMaterialColors();
  const ink = useContext(Ink);

  const title =
    !ink && (style?.typography?.startsWith("headline") || style?.typography === "titleLarge");

  return (
    <Label
      heading={title}
      numberOfLines={maxLines}
      textStyle={{
        color: color ?? ink ?? c.onSurface,
        fontSize: style?.fontSize ?? sizes.get(style?.typography ?? "") ?? 16,
        lineHeight: style?.lineHeight ?? (style?.typography === "bodyLarge" ? 22 : undefined),
        fontWeight: style?.fontWeight ?? (ink ? "600" : "400"),
        letterSpacing: style?.letterSpacing,
        textAlign: style?.textAlign,
      }}
    >
      {Children.toArray(children).map(String).join("")}
    </Label>
  );
}

function useControl(props: Props, kind: "filled" | "tonal" | "plain" | "choice" | "tab") {
  const c = useMaterialColors();
  const { colors, modifiers = [], selected, onClick, enabled = true } = props;
  const tab = kind === "tab";
  const horizontal = useContext(WideNav);
  const defaults = buttonColors(c, kind, selected);

  const backgroundColor =
    (!enabled ? colors?.disabledContainerColor : undefined) ??
    colors?.containerColor ??
    defaults.fill;

  const ink =
    (!enabled ? colors?.disabledContentColor : undefined) ?? colors?.contentColor ?? defaults.ink;

  const style: FrameStyle = {
    backgroundColor,
    minHeight: 48,
    borderRadius: 12,
    flexDirection: tab && !horizontal ? "column" : "row",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: props.contentPadding?.start ?? (tab && !horizontal ? 1 : 12),
    paddingVertical: 8,
    gap: tab && !horizontal ? 3 : props.contentPadding ? 0 : 8,
    minWidth: 0,
    flex: kind === "choice" || (tab && !horizontal) ? 1 : undefined,
  };

  for (const mod of modifiers) {
    Object.assign(style, mod.style);
  }

  return (
    <Stack
      selected={selected}
      disabled={!enabled}
      press={onClick}
      label={modifiers.find((m) => m.label)?.label}
      style={style}
    >
      <Ink.Provider value={ink}>{props.children}</Ink.Provider>
    </Stack>
  );
}

export function Button(props: Props) {
  return useControl(props, "filled");
}

export function TextButton(props: Props) {
  return useControl(props, "plain");
}

export function FilledTonalButton(props: Props) {
  return useControl(props, "tonal");
}

export const IconButton = TextButton;

const Content = Fragment;

export const FilterChip = Object.assign(FilledTonalButton, { Label: Content });

export const SegmentedButton = Object.assign((props: Props) => useControl(props, "choice"), {
  Label: Content,
});

export function SingleChoiceSegmentedButtonRow(props: Props) {
  return <Frame options={props} base={{ flexDirection: "row", gap: 5 }} />;
}

interface IconProps {
  source: SymbolName;
  contentDescription?: string;
  size?: number;
  tint?: string;
}

export function Icon({ source, contentDescription, size, tint }: IconProps) {
  const ink = useContext(Ink);

  return <Glyph name={source} size={size} color={tint ?? ink} label={contentDescription} />;
}

const WideNav = createContext(false);

export function NavigationBar({ children }: Props) {
  const c = useMaterialColors();
  const { width, fontScale } = useWindowDimensions();
  const wide = width / fontScale >= WIDE_SCREEN;

  return (
    <Stack
      style={{
        backgroundColor: c.surfaceContainerLow,
        paddingVertical: wide ? 12 : 6,
        paddingHorizontal: wide ? 24 : 8,
      }}
    >
      <Stack
        navigation
        style={{
          flexDirection: "row",
          width: "100%",
          maxWidth: wide ? TRAIN_WIDTH : 680,
          alignSelf: "center",
          alignItems: "center",
          gap: 4,
        }}
      >
        {wide ? (
          <Stack style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Stack style={{ backgroundColor: c.primary, borderRadius: 11, padding: 9 }}>
              <Glyph name="fitness_center" size={23} color={c.onPrimary} />
            </Stack>
            <Label heading textStyle={{ fontSize: 21, fontWeight: "700", color: c.onSurface }}>
              Set &amp; Signal
            </Label>
          </Stack>
        ) : null}
        <WideNav.Provider value={wide}>{children}</WideNav.Provider>
      </Stack>
    </Stack>
  );
}

export const NavigationBarItem = Object.assign((props: Props) => useControl(props, "tab"), {
  Label: Content,
  Icon: Content,
});

function Bar({ children }: Props) {
  return (
    <Stack
      style={{
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
        paddingHorizontal: 18,
        minHeight: 62,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
      }}
    >
      {children}
    </Stack>
  );
}

function Title({ children }: Props) {
  return <Stack style={{ flex: 1 }}>{children}</Stack>;
}

export const TopAppBar = Object.assign(Bar, { Title, NavigationIcon: Content, Actions: Content });

function TrailingContent({ children }: Props) {
  const c = useMaterialColors();

  return <Ink.Provider value={c.primary}>{children}</Ink.Provider>;
}

function ListRow({ children, ...props }: Props) {
  const items = Children.toArray(children);
  const trailing = items.find((item) => isValidElement(item) && item.type === TrailingContent);

  return (
    <Row
      {...props}
      modifiers={[...(props.modifiers ?? []), { style: { padding: 16 } }]}
      horizontalArrangement={{ spacedBy: 12 }}
      verticalAlignment="center"
    >
      <Stack style={{ flex: 1, gap: 4 }}>{items.filter((item) => item !== trailing)}</Stack>
      {trailing}
    </Row>
  );
}

export const ListItem = Object.assign(ListRow, {
  HeadlineContent: Content,
  SupportingContent: Content,
  TrailingContent,
});

function Page({ children, contentPadding, verticalArrangement }: Props) {
  return (
    <ScrollView style={pageStyle}>
      <Stack
        style={{
          width: "100%",
          paddingHorizontal: contentPadding?.start ?? 16,
          paddingTop: contentPadding?.top,
          paddingBottom: contentPadding?.bottom,
          gap: gap(verticalArrangement, 10),
        }}
      >
        {children}
      </Stack>
    </ScrollView>
  );
}

const pageStyle = { flex: 1, minHeight: 0, width: "100%" } as const;

interface ItemsProps<T> {
  data: T[];
  keyExtractor: (item: T, index: number) => string;
  children: (entry: { item: T; index: number }) => ReactNode;
}

function Items<T>({ data, keyExtractor, children }: ItemsProps<T>) {
  return (
    <>
      {data.map((item, index) => (
        <Fragment key={keyExtractor(item, index)}>{children({ item, index })}</Fragment>
      ))}
    </>
  );
}

export const LazyColumn = Object.assign(Page, { Items });

interface FieldProps extends Props {
  value: ObservableState<string>;
  onValueChange: (text: string) => void;
  singleLine: boolean;
  maxLength: number;
  keyboardOptions: { keyboardType: string };
}

function SupportingText({ children }: Props) {
  const c = useMaterialColors();

  return <Ink.Provider value={c.error}>{children}</Ink.Provider>;
}

function Field({
  modifiers,
  children,
  value,
  onValueChange,
  singleLine,
  maxLength,
  keyboardOptions,
}: FieldProps) {
  const c = useMaterialColors();
  const items = Children.toArray(children);
  const support = items.find((item) => isValidElement(item) && item.type === SupportingText);

  return (
    <Stack style={{ gap: 6, alignSelf: "stretch" }}>
      <Stack
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        {items.filter((item) => item !== support)}
      </Stack>
      <TextInput
        accessibilityLabel={modifiers?.find((modifier) => modifier.label)?.label}
        value={value}
        onChangeText={onValueChange}
        multiline={!singleLine}
        maxLength={maxLength}
        keyboardType={keyboardOptions.keyboardType === "decimal" ? "decimal-pad" : "default"}
        style={{
          padding: 13,
          borderWidth: 1,
          borderColor: support ? c.error : c.outlineVariant,
          borderRadius: 10,
          height: singleLine ? 48 : 96,
          width: "100%",
          backgroundColor: c.surfaceContainerLow,
        }}
        textStyle={{ color: c.onSurface, fontSize: 16 }}
        cursorColor={c.primary}
      />
      {support}
    </Stack>
  );
}

export const OutlinedTextField = Object.assign(Field, {
  Label: Content,
  Suffix: Content,
  SupportingText,
});

interface ModalProps extends Props {
  onDismissRequest: () => void;
}

export function ModalBottomSheet({ children, onDismissRequest }: ModalProps) {
  const c = useMaterialColors();

  const body = (
    <Stack style={{ width: "100%", maxWidth: 560, alignSelf: "center", gap: 14 }}>{children}</Stack>
  );

  return (
    <BottomSheet
      isPresented
      onDismiss={onDismissRequest}
      containerColor={c.surfaceContainerLow}
      contentPadding={0}
      snapPoints={Platform.OS === "ios" ? [{ fraction: 0.76 }, "full"] : undefined}
    >
      {Platform.OS === "ios" ? <ScrollView>{body}</ScrollView> : body}
    </BottomSheet>
  );
}

function Confirmation({ children, onDismissRequest }: ModalProps) {
  return (
    <ModalBottomSheet onDismissRequest={onDismissRequest}>
      <Stack style={{ padding: 20, gap: 14, alignSelf: "stretch" }}>{children}</Stack>
    </ModalBottomSheet>
  );
}

export const AlertDialog = Object.assign(Confirmation, {
  Title: Content,
  Text: Content,
  ConfirmButton: Content,
  DismissButton: Content,
});

interface SnackbarProps {
  ref: Ref<{ showSnackbar: (options: { message: string }) => Promise<void> }>;
}

export function SnackbarHost({ ref }: SnackbarProps) {
  const [message, setMessage] = useState("");
  useImperativeHandle(
    ref,
    () => ({
      showSnackbar({ message: text }) {
        setMessage(text);

        return Promise.resolve();
      },
    }),
    [],
  );
  useEffect(() => {
    const id = setTimeout(() => setMessage(""), 4000);

    return () => clearTimeout(id);
  }, [message]);

  return message ? (
    <Stack live style={{ backgroundColor: "#34353a", padding: 12 }}>
      <Label textStyle={{ color: "white" }}>{message}</Label>
    </Stack>
  ) : null;
}
