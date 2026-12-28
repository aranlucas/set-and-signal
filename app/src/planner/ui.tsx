import type { ReactNode } from "react";
import { useState, useContext, createContext } from "react";
import { View, Text, Pressable, TextInput } from "react-native";
import type { AppState } from "@/shared/lib/types";

export interface ScreenProps {
  state: AppState;
  go: (route: string) => void;
  save: (mutate: (state: AppState) => void, route?: string) => void;
  fail: (cause: unknown) => void;
}

const day = {
  paper: "#f3f6f2",
  card: "#ffffff",
  ink: "#172823",
  muted: "#486459",
  accent: "#12644e",
  contrast: "#ffffff",
  soft: "#def2e8",
  line: "#bbd2c7",
  danger: "#b33b28",
};

const night = {
  paper: "#101916",
  card: "#1c2824",
  ink: "#effaf5",
  muted: "#b5cac0",
  accent: "#88dfba",
  contrast: "#042f21",
  soft: "#284e43",
  line: "#42564d",
  danger: "#ffa891",
};

const Colors = createContext(day);

export function Theme({ children, dark }: ThemeProps) {
  return <Colors.Provider value={dark ? night : day}>{children}</Colors.Provider>;
}

export const useColors = () => useContext(Colors);

interface Content {
  children: ReactNode;
}

export function Card({ children }: Content) {
  const c = useColors();

  return (
    <View style={{ backgroundColor: c.card, padding: 16, borderRadius: 18, gap: 12 }}>
      {children}
    </View>
  );
}

export function Row({ children }: Content) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      {children}
    </View>
  );
}

export function Title({ children }: Content) {
  const c = useColors();

  return (
    <Text accessibilityRole="header" style={{ color: c.ink, fontWeight: "700", fontSize: 20 }}>
      {children}
    </Text>
  );
}

export function Info({ children }: Content) {
  const c = useColors();

  return <Text style={{ color: c.muted, fontSize: 15, lineHeight: 22 }}>{children}</Text>;
}

interface ButtonProps extends Content {
  onPress: () => void;
  active?: boolean;
  label?: string;
  danger?: boolean;
  disabled?: boolean;
  check?: boolean;
}

export function Button({
  children,
  onPress,
  active = false,
  label,
  danger = false,
  disabled = false,
  check,
}: ButtonProps) {
  const c = useColors();

  return (
    <Pressable
      accessibilityRole={check === undefined ? "button" : "checkbox"}
      accessibilityLabel={label}
      aria-checked={check}
      aria-selected={active}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: active ? c.accent : c.soft,
        borderRadius: 13,
        paddingHorizontal: 14,
        minHeight: 44,
        paddingVertical: 11,
        justifyContent: "center",
        opacity: pressed || disabled ? 0.55 : 1,
      })}
    >
      <Text
        style={{
          color: danger ? c.danger : active ? c.contrast : c.ink,
          fontSize: 15,
          fontWeight: "600",
          textAlign: "center",
        }}
      >
        {children}
      </Text>
    </Pressable>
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
}

export function Input({
  label,
  value,
  set,
  number = false,
  multi = false,
  secure = false,
  hint,
}: InputProps) {
  const c = useColors();
  const [editing, edit] = useState<string | null>(null);

  return (
    <View style={{ gap: 5, flexGrow: 1, flexBasis: number ? 100 : "auto", minWidth: 82 }}>
      <Text style={{ color: c.muted, fontSize: 13 }}>{hint ?? label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={editing ?? value}
        onBlur={() => edit(null)}
        onChangeText={(text) => {
          if (number) {
            if (!/^\d*([.,]\d*)?$/.test(text)) {
              return;
            }

            edit(text);
          }

          set(number ? text.replace(",", ".") : text);
        }}
        keyboardType={number ? "decimal-pad" : "default"}
        secureTextEntry={secure}
        multiline={multi}
        style={{
          borderColor: c.line,
          borderWidth: 1,
          borderRadius: 10,
          padding: 10,
          color: c.ink,
          fontSize: 16,
          minHeight: multi ? 90 : 44,
        }}
      />
    </View>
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

interface ThemeProps {
  children: ReactNode;
  dark: boolean;
}
