import { Pressable, Text, View } from "react-native";

interface QuickLogProps {
  exercises: {
    name: string;
    sets: { label: string; done: boolean }[];
    onPress: (index: number) => void;
  }[];
}

export function QuickLog({ exercises }: QuickLogProps) {
  return (
    <View style={{ gap: 12 }}>
      {exercises.map(({ name, sets, onPress }, index) => (
        <View
          key={index}
          style={{ backgroundColor: "#123a31", padding: 16, borderRadius: 20, gap: 14 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ color: "#ffffff", flex: 1, fontSize: 18, fontWeight: "700" }}>
              {name}
            </Text>
            <Text style={{ color: "#c4ead9" }}>
              {sets.filter((set) => set.done).length} / {sets.length}
            </Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {sets.map(({ label, done }, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityState={{ selected: done }}
                accessibilityLabel={`${name}, ${i + 1}, ${label}`}
                onPress={() => onPress(i)}
                style={({ pressed }) => ({
                  minWidth: 72,
                  flexGrow: 1,
                  alignItems: "center",
                  borderRadius: 14,
                  padding: 10,
                  gap: 4,
                  backgroundColor: done ? "#bcf7cf" : "#285348",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text
                  style={{ fontWeight: "700", fontSize: 17, color: done ? "#103a2d" : "#ffffff" }}
                >
                  {done ? "✓ " : ""}
                  {i + 1}
                </Text>
                <Text style={{ color: done ? "#103a2d" : "#d1eee4" }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
