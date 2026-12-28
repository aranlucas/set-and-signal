/* oxlint-disable shadcn/no-inline-styles -- React Native layout uses style arrays and dynamic Material colors. */
/* oxlint-disable react/only-export-components -- The platform module mirrors the Expo UI compound components and hooks. */
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useImperativeHandle,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import {
  View,
  Modal,
  Pressable,
  Text as Label,
  TextInput,
  ScrollView,
  type ViewStyle,
  type TextStyle,
} from "react-native";
import { Glyph, type SymbolName } from "./glyph";
import type { Modifier } from "./modifiers";

const light = {
  background: "#f3f6f2",
  primary: "#12644e",
  onPrimary: "#fff",
  primaryContainer: "#caf4df",
  onPrimaryContainer: "#073e31",
  secondaryContainer: "#d6eae1",
  surfaceContainerLow: "#fff",
  surfaceContainerHighest: "#e1e9e4",
  onSurface: "#172823",
  onSurfaceVariant: "#52665e",
  outlineVariant: "#d2dfd8",
  error: "#ab341d",
  errorContainer: "#ffdad2",
  onErrorContainer: "#661600",
};

const dark = {
  background: "#101916",
  primary: "#88dfba",
  onPrimary: "#042f21",
  primaryContainer: "#124c39",
  onPrimaryContainer: "#ccffe7",
  secondaryContainer: "#284e43",
  surfaceContainerLow: "#1c2824",
  surfaceContainerHighest: "#34463e",
  onSurface: "#effaf5",
  onSurfaceVariant: "#b5cac0",
  outlineVariant: "#42564d",
  error: "#ffa891",
  errorContainer: "#6b2619",
  onErrorContainer: "#ffdbd1",
};

export const Palette = createContext(light);
export const useMaterialColors = () => useContext(Palette);

export function palette(theme: string) {
  return theme === "dark" ? dark : light;
}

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
  horizontalArrangement?: Arrangement;
  verticalArrangement?: Arrangement;
  horizontalAlignment?: string;
  verticalAlignment?: string;
  selected?: boolean;
  onClick?: () => void;
  enabled?: boolean;
}

function layout(props: Props, row = false): ViewStyle {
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
    alignItems: alignment === "center" ? "center" : alignment === "end" ? "flex-end" : "stretch",
  };
}

interface FrameProps {
  options: Props;
  base: ViewStyle;
}

function Frame({ options: props, base }: FrameProps) {
  const mods = props.modifiers ?? [];
  const action = mods.find((m) => m.press);
  const styles = [base, ...mods.map((m) => m.style)];
  const label = mods.find((m) => m.label)?.label;

  if (action) {
    return (
      <Pressable
        accessibilityRole={action.checked === undefined ? "button" : "switch"}
        aria-checked={action.checked}
        accessibilityLabel={label}
        onPress={action.press}
        style={styles}
      >
        {props.children}
      </Pressable>
    );
  }

  return (
    <View style={styles} accessibilityLabel={label}>
      {props.children}
    </View>
  );
}

export function Column(props: Props) {
  return <Frame options={props} base={layout(props)} />;
}

export function Row(props: Props) {
  return <Frame options={props} base={layout(props, true)} />;
}

export function FlowRow(props: Props) {
  return <Frame options={props} base={{ ...layout(props, true), flexWrap: "wrap", rowGap: 6 }} />;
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
  return <View style={{ height: 1, backgroundColor: color }} />;
}

interface ProgressProps {
  progress: number;
}

export function LinearProgressIndicator({ progress }: ProgressProps) {
  const c = useMaterialColors();

  return (
    <View
      style={{
        height: 6,
        backgroundColor: c.surfaceContainerHighest,
        borderRadius: 6,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: 6,
          width: `${Math.min(100, 100 * progress)}%`,
          backgroundColor: c.primary,
        }}
      />
    </View>
  );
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
  style?: { fontSize?: number; fontWeight?: TextStyle["fontWeight"]; typography?: string };
  maxLines?: number;
}

export function Text({ style, color, children, maxLines }: TextProps) {
  const c = useMaterialColors();
  const ink = useContext(Ink);

  return (
    <Label
      numberOfLines={maxLines}
      style={{
        color: color ?? ink ?? c.onSurface,
        fontSize: style?.fontSize ?? sizes.get(style?.typography ?? "") ?? 16,
        fontWeight: style?.fontWeight ?? (ink ? "600" : "400"),
        flexShrink: 1,
      }}
    >
      {children}
    </Label>
  );
}

function useControl(props: Props, kind: "filled" | "tonal" | "plain" | "choice" | "tab") {
  const c = useMaterialColors();
  const { colors, modifiers = [], selected, onClick, enabled = true } = props;
  const active = kind === "filled" || selected;

  const backgroundColor =
    colors?.containerColor ??
    (active
      ? c.primary
      : kind === "plain" || kind === "tab"
        ? "transparent"
        : c.surfaceContainerHighest);

  const ink =
    colors?.contentColor ?? (active ? c.onPrimary : kind === "plain" ? c.primary : c.onSurface);

  return (
    <Pressable
      accessibilityRole="button"
      aria-selected={selected}
      aria-disabled={!enabled}
      disabled={!enabled}
      onPress={onClick}
      accessibilityLabel={modifiers.find((m) => m.label)?.label}
      style={({ pressed }) => [
        {
          backgroundColor,
          minHeight: 44,
          borderRadius: 18,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: kind === "tab" ? 1 : 8,
          paddingVertical: 8,
          gap: 3,
          minWidth: 0,
          opacity: enabled ? (pressed ? 0.7 : 1) : 0.52,
          flex: kind === "choice" || kind === "tab" ? 1 : undefined,
        },
        ...modifiers.map((m) => m.style),
      ]}
    >
      <Ink.Provider value={ink}>{props.children}</Ink.Provider>
    </Pressable>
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

export const RNHostView = Content;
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
}

export function Icon({ source, contentDescription }: IconProps) {
  return <Glyph name={source} color={useContext(Ink)} label={contentDescription} />;
}

export function NavigationBar({ children }: Props) {
  const c = useMaterialColors();

  return (
    <View
      style={{
        backgroundColor: c.surfaceContainerLow,
        padding: 8,
        borderTopColor: c.outlineVariant,
        borderTopWidth: 1,
      }}
    >
      <View
        style={{ flexDirection: "row", width: "100%", maxWidth: 680, alignSelf: "center", gap: 4 }}
      >
        {children}
      </View>
    </View>
  );
}

export const NavigationBarItem = Object.assign((props: Props) => useControl(props, "tab"), {
  Label: Content,
  Icon: Content,
});

function Bar({ children }: Props) {
  return (
    <View
      style={{
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
        paddingHorizontal: 18,
        minHeight: 68,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
      }}
    >
      {children}
    </View>
  );
}

function Title({ children }: Props) {
  return <View style={{ flex: 1 }}>{children}</View>;
}

export const TopAppBar = Object.assign(Bar, { Title, NavigationIcon: Content, Actions: Content });

export const ListItem = Object.assign(
  (props: Props) => (
    <Frame
      options={props}
      base={{ padding: 16, gap: 4, borderBottomWidth: 1, borderBottomColor: "#88998833" }}
    />
  ),
  { HeadlineContent: Content, SupportingContent: Content, TrailingContent: Content },
);

interface SwitchProps {
  value: boolean;
}

export function Switch({ value }: SwitchProps) {
  const c = useMaterialColors();

  return (
    <View
      style={{
        width: 42,
        borderRadius: 14,
        backgroundColor: value ? c.primary : c.outlineVariant,
        padding: 4,
        alignItems: value ? "flex-end" : "flex-start",
      }}
    >
      <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c.background }} />
    </View>
  );
}

interface ScrollProps extends Props {
  contentPadding?: { top: number; bottom: number; start: number; end: number };
}

function Page({ children, contentPadding, verticalArrangement }: ScrollProps) {
  return (
    <ScrollView
      style={{ flex: 1, minHeight: 0 }}
      contentContainerStyle={{
        alignSelf: "center",
        width: "100%",
        maxWidth: 680,
        paddingHorizontal: 16,
        paddingTop: contentPadding?.top,
        paddingBottom: contentPadding?.bottom,
        gap: gap(verticalArrangement, 10),
      }}
    >
      {children}
    </ScrollView>
  );
}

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

export function useNativeState(initial: string) {
  const [value, set] = useState(initial);

  return { get: () => value, set };
}

interface FieldProps extends Props {
  value: ReturnType<typeof useNativeState>;
  onValueChange: (text: string) => void;
  singleLine: boolean;
  maxLength: number;
  keyboardOptions: { keyboardType: string };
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

  return (
    <View style={{ gap: 6 }}>
      {children}
      <TextInput
        accessibilityLabel={modifiers?.find((modifier) => modifier.label)?.label}
        value={value.get()}
        onChangeText={onValueChange}
        multiline={!singleLine}
        maxLength={maxLength}
        keyboardType={keyboardOptions.keyboardType === "decimal" ? "decimal-pad" : "default"}
        style={{
          padding: 13,
          borderWidth: 1,
          borderColor: c.outlineVariant,
          borderRadius: 10,
          color: c.onSurface,
          fontSize: 16,
        }}
      />
    </View>
  );
}

export const OutlinedTextField = Object.assign(Field, {
  Label: Content,
  Suffix: Content,
  SupportingText: Content,
});

interface ModalProps extends Props {
  onDismissRequest: () => void;
}

export function ModalBottomSheet({ children, onDismissRequest }: ModalProps) {
  const c = useMaterialColors();

  return (
    <Modal transparent visible onRequestClose={onDismissRequest} animationType="fade">
      <View
        style={{
          flex: 1,
          backgroundColor: "#0006",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Pressable
          accessibilityLabel="Dismiss"
          accessibilityRole="button"
          style={{ position: "absolute", inset: 0 }}
          onPress={onDismissRequest}
        />
        <View
          style={{
            width: "92%",
            maxWidth: 540,
            maxHeight: "85%",
            backgroundColor: c.surfaceContainerLow,
            borderRadius: 22,
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, gap: 14 }}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export const AlertDialog = Object.assign(ModalBottomSheet, {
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
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: "#173e32", padding: 12 }}>
      <Label style={{ color: "white" }}>{message}</Label>
    </View>
  ) : null;
}
