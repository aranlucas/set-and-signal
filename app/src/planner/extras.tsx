import { RNHostView } from "@expo/ui";
import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { convertLoad } from "@set-and-signal/training/records";
import { isoOf } from "@/shared/lib/format";
import { useCloudUser } from "../data/cloud";
import { healthName, readWeights, photos, pickPhoto, writeWorkout } from "./platform";
import { Button, Card, Title, Info, Row, type ScreenProps } from "./ui";
import type { Workout } from "@/shared/lib/types";
import { shareTrainingFile } from "../data/exports";
import { nameOf } from "./model";

const date = (id: string) => isoOf(new Date(Number(id.split(".")[0])));

interface Photo {
  id: string;
  uri: string;
}

interface Reading {
  time: number;
  kg: number;
}

interface ShareProps {
  w: Workout;
  unit: string;
  fail: ScreenProps["fail"];
}

export function PhotoLog({ fail }: Pick<ScreenProps, "fail">) {
  const owner = useCloudUser()?.id ?? "";
  const [list, set] = useState<Photo[]>([]);
  const [first, choose] = useState("");
  const [last, select] = useState("");
  const [split, slide] = useState(50);
  const [width, measure] = useState(0);
  const [remove, ask] = useState(false);
  useEffect(() => {
    let live = true;
    void photos(owner)
      .then((rows) => {
        if (live) {
          set(rows);
        }

        return rows;
      })
      .catch(fail);

    return () => {
      live = false;
    };
  }, [owner, fail]);
  const a = list.find((row) => row.id === first) ?? list[0];
  const b = list.find((row) => row.id === last) ?? list.at(-1);

  return (
    <Card>
      <Title>Progress photos</Title>
      <Info>Private to this device. Excluded from sync and backups.</Info>
      <Button
        onPress={() =>
          void pickPhoto()
            .then(async (uri) => {
              if (uri) {
                set(await photos(owner, uri));
                select("");
                ask(false);
              }

              return uri;
            })
            .catch(fail)
        }
      >
        Add photo
      </Button>
      {a && b ? (
        <>
          <Info>
            {date(a.id)} · {date(b.id)}
          </Info>
          <RNHostView matchContents={{ vertical: true }}>
            <View>
              {" "}
              <View
                style={{ height: 340, overflow: "hidden" }}
                onLayout={(e) => measure(e.nativeEvent.layout.width)}
              >
                <Image source={{ uri: b.uri }} style={{ width, height: 340 }} resizeMode="cover" />
                <View
                  style={{
                    position: "absolute",
                    width: (width * split) / 100,
                    height: 340,
                    overflow: "hidden",
                    borderRightWidth: 2,
                    borderColor: "white",
                  }}
                >
                  <Image
                    source={{ uri: a.uri }}
                    style={{ width, height: 340 }}
                    resizeMode="cover"
                  />
                </View>
              </View>
              <View
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel="Photo comparison"
                accessibilityValue={{ min: 0, max: 100, now: split }}
                accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
                onAccessibilityAction={(e) =>
                  slide(
                    Math.min(
                      100,
                      Math.max(0, split + (e.nativeEvent.actionName === "increment" ? 5 : -5)),
                    ),
                  )
                }
                onStartShouldSetResponder={() => true}
                onResponderGrant={(e) =>
                  slide(Math.min(100, Math.max(0, (e.nativeEvent.locationX / width) * 100)))
                }
                onResponderMove={(e) =>
                  slide(Math.min(100, Math.max(0, (e.nativeEvent.locationX / width) * 100)))
                }
                style={{ height: 40, justifyContent: "center" }}
              >
                <View pointerEvents="none" style={{ height: 6, backgroundColor: "#93afa3" }} />
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    left: ((width - 24) * split) / 100,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: "#208362",
                  }}
                />
              </View>
            </View>
          </RNHostView>{" "}
          {list.map((row, i) => (
            <Row key={row.id}>
              <Info>
                {i + 1} · {date(row.id)}
              </Info>
              <Button selected={a === row} onPress={() => choose(row.id)}>
                Before
              </Button>
              <Button
                selected={b === row}
                onPress={() => {
                  select(row.id);
                  ask(false);
                }}
              >
                After
              </Button>
            </Row>
          ))}
          <Button
            danger
            onPress={() =>
              remove
                ? void photos(owner, undefined, b.id)
                    .then((rows) => {
                      set(rows);
                      ask(false);

                      return rows;
                    })
                    .catch(fail)
                : ask(true)
            }
          >
            {remove ? "Confirm deletion" : "Delete selected after photo"}
          </Button>
        </>
      ) : null}
    </Card>
  );
}

export function HealthImport({ save, fail }: Pick<ScreenProps, "save" | "fail">) {
  const [pending, preview] = useState<Reading[] | null>(null);

  if (!healthName) {
    return null;
  }

  return (
    <Card>
      <Title>{healthName}</Title>
      <Button
        onPress={() =>
          void readWeights()
            .then((rows) => preview(rows.filter((s) => s.kg > 0 && Number.isFinite(s.time))))
            .catch(fail)
        }
      >
        Read recent weigh-ins
      </Button>
      {pending ? (
        <>
          <Info>
            {pending.length} readings. Imported measurements become part of your planner and sync
            when signed in.
          </Info>
          <Button
            disabled={!pending.length}
            onPress={() => {
              save((d) => {
                const known = new Set(d.bodyweight.map((b) => b.t));

                for (const { kg, time } of pending) {
                  if (!known.has(time)) {
                    d.bodyweight.push({
                      d: isoOf(new Date(time)),
                      w: convertLoad(kg, "kg", d.unit),
                      t: time,
                    });
                    known.add(time);
                  }
                }

                d.bodyweight.sort((a, b) => a.d.localeCompare(b.d) || (a.t ?? 0) - (b.t ?? 0));
              });
              preview(null);
            }}
          >
            Import new readings
          </Button>
        </>
      ) : null}
    </Card>
  );
}

const escapeXml = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function workoutImage(w: Workout, unit: string) {
  const lines = [
    w.name,
    w.d + "  ·  " + Number(w.vol.toFixed(2)) + " " + unit + " lifted",
    ...w.entries.flatMap((e) => {
      const sets = e.sets
        .filter((s) => s.done)
        .map((s) =>
          "r" in s
            ? s.w +
              " " +
              unit +
              " × " +
              (s.left === undefined ? s.r : s.left + "L / " + (s.r - s.left) + "R")
            : "sec" in s
              ? s.sec + " s"
              : s.min + " min · " + s.speed + " km/h",
        );

      return [
        (w.prs.includes(e.id) ? "★ PR  " : "") + (e.muscleSnapshot?.n ?? nameOf(e.id)),
        ...sets.map((s, i) => "Set " + (i + 1) + "   " + s),
      ];
    }),
  ];

  const height = 150 + lines.length * 48;

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="850" height="' +
    height +
    '"><rect width="100%" height="100%" fill="#102922"/><g font-family="sans-serif" font-size="26" fill="#f2f7f5"><text x="44" y="60" fill="#8ce2b4">SET &amp; SIGNAL</text>' +
    lines
      .map(
        (line, i) =>
          '<text x="44" y="' +
          (124 + i * 48) +
          '" ' +
          (line.length > 46 ? 'textLength="750" lengthAdjust="spacingAndGlyphs"' : "") +
          ">" +
          escapeXml(line) +
          "</text>",
      )
      .join("") +
    "</g></svg>"
  );
}

export function ShareWorkout({ w, unit, fail }: ShareProps) {
  const [sent, show] = useState(false);

  return (
    <>
      <Button
        onPress={() =>
          void shareTrainingFile(workoutImage(w, unit), "workout-" + w.d + ".svg").catch(fail)
        }
      >
        Share workout image
      </Button>
      {healthName ? (
        <Button
          disabled={sent}
          onPress={() =>
            void writeWorkout(w)
              .then(() => show(true))
              .catch(fail)
          }
        >
          {sent ? "Exported" : "Save strength workout to " + healthName}
        </Button>
      ) : null}
    </>
  );
}
