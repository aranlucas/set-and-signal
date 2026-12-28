import {
  backupTooLargeMessage,
  maxBackupBytes,
  parseBackup,
  serializeBackup,
} from "../domain/backup";
import type { AppState } from "../domain/workout";
import { toCSV } from "../domain/csv";

export function shareTrainingFile(contents: string, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([contents], {
      type: name.endsWith(".svg")
        ? "image/svg+xml"
        : name.endsWith(".csv")
          ? "text/csv"
          : "application/json",
    }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);

  return Promise.resolve();
}

export async function exportData(state: AppState, format: "json" | "csv") {
  const { contents, warning } =
    format === "json" ? serializeBackup(state) : { contents: toCSV(state), warning: null };

  await shareTrainingFile(contents, `set-and-signal-${Date.now()}.${format}`);

  return warning ?? "Download started.";
}

export async function importData() {
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });

  if (!file) {
    return null;
  }

  if (file.size > maxBackupBytes) {
    throw new Error(backupTooLargeMessage);
  }

  return parseBackup(await file.text());
}
