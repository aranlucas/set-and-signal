import { useWindowDimensions } from "react-native";
import { Column, Row, Text, useMaterialColors } from "./compose";
import {
  defaultMinSize,
  fillMaxWidth,
  paddingAll,
  background,
  semantics,
  weight,
  selectable,
} from "./layout";
import { roundedClip } from "./modifiers";

interface QuickLogProps {
  exercises: {
    name: string;
    group?: string;
    target?: string;
    sets: { label: string; done: boolean; result?: string; missed?: boolean }[];
    onPress: (index: number) => void;
  }[];
}

export function QuickLog({ exercises }: QuickLogProps) {
  const c = useMaterialColors();
  const { width, fontScale } = useWindowDimensions();
  // Keep an entire 5×5 lift in one row at 320 dp. Longer custom sets wrap.
  const columns = Math.max(1, Math.min(5, Math.floor((width - 50) / (48 * fontScale + 6))));

  return (
    <Column modifiers={[fillMaxWidth()]} verticalArrangement={{ spacedBy: 10 }}>
      {exercises.map(({ name, group, target, sets, onPress }, index) => (
        <Column
          key={index}
          modifiers={[
            fillMaxWidth(),
            roundedClip(16),
            background(c.surfaceContainerLow),
            paddingAll(12),
          ]}
          verticalArrangement={{ spacedBy: 10 }}
        >
          {group ? (
            <Text color={c.primary} style={{ fontSize: 13, fontWeight: "600" }}>
              {group}
            </Text>
          ) : null}
          <Row
            modifiers={[fillMaxWidth()]}
            horizontalArrangement={{ spacedBy: 8 }}
            verticalAlignment="center"
          >
            <Column modifiers={[weight(1)]}>
              <Text style={{ fontSize: 17, fontWeight: "700" }}>{name}</Text>
            </Column>
            <Text color={c.onSurfaceVariant} style={{ fontSize: 15, fontWeight: "600" }}>
              {target ?? sets.filter((set) => set.done).length + " / " + sets.length}
            </Text>
          </Row>
          {Array.from({ length: Math.ceil(sets.length / columns) }, (_, line) => (
            <Row key={line} horizontalArrangement={{ spacedBy: 6 }} modifiers={[fillMaxWidth()]}>
              {sets
                .slice(line * columns, (line + 1) * columns)
                .map(({ label, done, result, missed }, offset) => {
                  const i = line * columns + offset;

                  return (
                    <Column
                      key={i}
                      horizontalAlignment="center"
                      verticalArrangement="center"
                      modifiers={[
                        weight(1),
                        defaultMinSize({ minHeight: 52 }),
                        roundedClip(12),
                        background(
                          missed ? c.errorContainer : done ? c.primary : c.surfaceContainerHighest,
                        ),
                        semantics({ contentDescription: name + ", " + (i + 1) + ", " + label }),
                        selectable(done, () => onPress(i)),
                      ]}
                    >
                      <Text
                        color={missed ? c.onErrorContainer : done ? c.onPrimary : c.onSurface}
                        style={{ fontWeight: "700", fontSize: 18 }}
                      >
                        {done ? (result ?? "✓") : i + 1}
                      </Text>
                    </Column>
                  );
                })}
            </Row>
          ))}
        </Column>
      ))}
    </Column>
  );
}
