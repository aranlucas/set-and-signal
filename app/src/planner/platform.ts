import { Share } from "react-native";
import { File, Paths } from "expo-file-system";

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

export function mcpEndpoint(base: string) {
  return base ? base + "/mcp" : "";
}

export const shareLabel = "Share";

export async function sharePlannerText(message: string) {
  await Share.share({ message });

  return "";
}
