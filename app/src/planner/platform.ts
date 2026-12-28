import { Share } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Workout } from "@/shared/lib/types";
import { File, Paths, Directory } from "expo-file-system";

export const demo = false;

export function initialRoute() {
  return "";
}

export function legacyProfile(owner: string): string | null {
  if (owner) {
    return null;
  }

  // Read the previous standalone backup only until the first SQLite commit.
  const file = new File(Paths.document, "workset-state.json");

  return file.exists ? file.textSync() : null;
}

export function updateRoute(_route: string) {}

export function listenRoute(_listener: () => void) {
  return () => {};
}

export function writeGuest(_raw: string, _expected?: string | null) {
  return false;
}

export async function pickPhoto() {
  const { getDocumentAsync } = await import("expo-document-picker");

  const result = await getDocumentAsync({
    type: ["image/jpeg", "image/png"],
    copyToCacheDirectory: true,
  });

  if (result.canceled) {
    return null;
  }

  const asset = result.assets[0];
  const file = new File(asset.uri);

  if (file.size > 8000000) {
    throw new Error("Choose a photo under 8 MB.");
  }

  return (
    "data:" +
    (asset.mimeType === "image/png" ? "image/png" : "image/jpeg") +
    ";base64," +
    (await file.base64())
  );
}

export async function readWeights() {
  const now = Date.now();

  if (process.env.EXPO_OS === "ios") {
    const hk = await import("@kingstinct/react-native-healthkit");
    await hk.requestAuthorization({ toRead: ["HKQuantityTypeIdentifierBodyMass"] });

    const samples = await hk.queryQuantitySamples("HKQuantityTypeIdentifierBodyMass", {
      unit: "kg",
      limit: 100,
      ascending: false,
    });

    return samples.map((s) => ({ kg: s.quantity, time: s.startDate.getTime() }));
  }

  const hc = await import("react-native-health-connect");

  if (!(await hc.initialize())) {
    throw new Error("Health Connect is unavailable.");
  }

  await hc.requestPermission([{ accessType: "read", recordType: "Weight" }]);

  const { records } = await hc.readRecords("Weight", {
    timeRangeFilter: {
      operator: "between",
      startTime: new Date(now - 29 * 86400000).toISOString(),
      endTime: new Date(now).toISOString(),
    },
  });

  return records.map((s) => ({ kg: s.weight.inKilograms, time: Date.parse(s.time) }));
}

export async function writeWorkout(w: Pick<Workout, "id" | "name" | "start" | "end">) {
  if (w.end <= w.start) {
    throw new Error("Choose a workout with a recorded duration.");
  }

  if (process.env.EXPO_OS === "ios") {
    const hk = await import("@kingstinct/react-native-healthkit");
    await hk.requestAuthorization({ toShare: ["HKWorkoutTypeIdentifier"] });
    await hk.saveWorkoutSample(
      hk.WorkoutActivityType.traditionalStrengthTraining,
      [],
      new Date(w.start),
      new Date(w.end),
      undefined,
      { HKMetadataKeySyncIdentifier: w.id, HKMetadataKeySyncVersion: 1 },
    );

    return;
  }

  const hc = await import("react-native-health-connect");

  if (!(await hc.initialize())) {
    throw new Error("Health Connect is unavailable.");
  }

  await hc.requestPermission([{ accessType: "write", recordType: "ExerciseSession" }]);
  await hc.insertRecords([
    {
      recordType: "ExerciseSession",
      title: w.name,
      exerciseType: hc.ExerciseType.STRENGTH_TRAINING,
      startTime: new Date(w.start).toISOString(),
      endTime: new Date(w.end).toISOString(),
      metadata: { clientRecordId: w.id, clientRecordVersion: 1 },
    },
  ]);
}

export const healthName = process.env.EXPO_OS === "ios" ? "Apple Health" : "Health Connect";

export async function photos(owner: string, add?: string, remove?: string) {
  const folder = new Directory(Paths.document, "progress-" + encodeURIComponent(owner));

  if (!folder.exists) {
    folder.create();
  }

  if (add) {
    await new File(folder, Date.now() + ".txt").write(add);
  }

  if (remove) {
    new File(folder, remove).delete();
  }

  return folder
    .list()
    .filter((f): f is File => f instanceof File && /^\d+\.txt$/.test(f.name))
    .map((file) => ({ id: file.name, uri: file.textSync() }))
    .toSorted((a, b) => a.id.localeCompare(b.id));
}

const davKey = (owner: string) =>
  "dav." + Array.from(owner, (s) => s.codePointAt(0)).join("-") + "-device";

export function backupConfig(owner: string, config?: string) {
  if (config === undefined) {
    return SecureStore.getItemAsync(davKey(owner));
  }

  return config
    ? SecureStore.setItemAsync(davKey(owner), config)
    : SecureStore.deleteItemAsync(davKey(owner));
}

export function mcpEndpoint(base: string) {
  return base ? base + "/mcp" : "";
}

export const shareLabel = "Share";

export async function sharePlannerText(message: string) {
  await Share.share({ message });

  return "";
}
