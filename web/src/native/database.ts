import initialize from "sql.js";
import wasm from "sql.js/dist/sql-wasm-browser.wasm?url";
import type { StorageDatabase } from "../../../apps/android/src/data/storage";

const sql = await initialize({ locateFile: () => wasm });

type Parameter = string | number | null;

// The shared store commits synchronously. Publish only complete SQLite images,
// and restore the last durable version if storage is full or another tab wrote.
export function openDatabaseSync(name: string): StorageDatabase {
  const key = (import.meta.env.VITE_DEMO === "1" ? "demo:" : "training:") + name;
  let saved = localStorage.getItem(key);

  const open = () =>
    new sql.Database(
      saved ? Uint8Array.from(atob(saved), (char) => char.codePointAt(0) ?? 0) : undefined,
    );

  let db = open();
  let writing = false;

  function transaction(task: () => void) {
    if (writing) {
      task();

      return;
    }

    if (localStorage.getItem(key) !== saved) {
      throw new Error("Workouts changed in another tab. Reload to continue.");
    }

    writing = true;

    try {
      task();
      const bytes = db.export();
      const parts: string[] = [];

      for (let i = 0; i < bytes.length; i += 8192) {
        parts.push(String.fromCodePoint(...bytes.subarray(i, i + 8192)));
      }

      const next = btoa(parts.join(""));
      localStorage.setItem(key, next);
      saved = next;
    } catch (error) {
      db.close();
      db = open();
      throw error;
    } finally {
      writing = false;
    }
  }

  function rows<T>(source: string, ...params: Parameter[]): T[] {
    const statement = db.prepare(source, params);

    try {
      const result: T[] = [];

      // The shared StorageDatabase contract supplies the row shape for each SQL projection.
      while (statement.step()) {
        // SAFETY: The shared SQLite queries supply T for the projected columns, matching expo-sqlite.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- sql.js exposes each projected row as a generic dictionary.
        result.push(statement.getAsObject() as T);
      }

      return result;
    } finally {
      statement.free();
    }
  }

  return {
    execSync(source) {
      transaction(() => {
        db.exec(source);
      });
    },
    runSync(source, ...params) {
      transaction(() => {
        db.run(source, params);
      });
    },
    getFirstSync<T>(source: string, ...params: Parameter[]) {
      return rows<T>(source, ...params)[0] ?? null;
    },
    getAllSync: rows,
    withTransactionSync: transaction,
  };
}
