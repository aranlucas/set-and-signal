import * as v from "valibot";
import { ConvexClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { api } from "@/shared/lib/api";
import { parseStoredState, type ParsedAppStatePatch } from "@/shared/lib/schemas";
import type { AppState } from "@/shared/lib/types";
import { joinState, splitState } from "../../../convex/model";

type CommitValue = { changes: Change[] };

export type SyncPhase = "loading" | "saving" | "saved" | "offline" | "error" | "conflict";

export type SyncStatus = { phase: SyncPhase; pending: number };

export type SyncConflict = { key: string; local: string | null; remote: string | null };

type EncodedRecord = [key: string, value: string];

type Identified = { id: string };

type Change = { key: string; expected: string | null; value: string | null };

const snapshot = makeFunctionReference<"query", Record<string, never>, unknown>(
  "training:snapshot",
);

// About 100 bytes, against hundreds of kilobytes for the snapshot. It carries the
// profile revision, which moves with every write.
const summary = makeFunctionReference<"query", Record<string, never>, unknown>("training:summary");

const commit = makeFunctionReference<"mutation", CommitValue, unknown>("training:commit");

const summarySchema = v.object({ lastSync: v.nullable(v.number()) });

const committedSchema = v.object({ previous: v.number(), revision: v.number() });

const collections = ["workouts", "routines", "customEx"] as const;

/** Reduces the items both states share to their id, which keeps order and identity comparable. */
function withoutShared(state: Partial<AppState>, other: Partial<AppState>): Partial<AppState> {
  const reduced = Object.fromEntries(
    collections.flatMap((field) => {
      const items = state[field];
      const shared = new Set<unknown>(other[field]);

      return items
        ? [[field, items.map((item) => (shared.has(item) ? { id: item.id } : item))]]
        : [];
    }),
  );

  return { ...state, ...reduced };
}

// Edits share everything they did not touch with the previous state, so an identical
// reference needs no encoding. Only what remains is compared by value.
function changesBetween(before: Partial<AppState>, after: Partial<AppState>): Change[] {
  const current = new Map<string, unknown>(Object.entries(after));
  const changed = Object.entries(before).filter(([field, value]) => current.get(field) !== value);
  const previous = new Map<string, unknown>(Object.entries(before));
  const edited = Object.entries(after).filter(([field, value]) => previous.get(field) !== value);
  const oldFields: Partial<AppState> = Object.fromEntries(changed);
  const nextFields: Partial<AppState> = Object.fromEntries(edited);

  const old = new Map(
    splitState(withoutShared(oldFields, nextFields)).map((row) => [row.key, row.value]),
  );

  const next = new Map(
    splitState(withoutShared(nextFields, oldFields)).map((row) => [row.key, row.value]),
  );

  return [...new Set([...old.keys(), ...next.keys()])].flatMap((key) => {
    const expected = old.get(key) ?? null;
    const value = next.get(key) ?? null;

    return expected === value ? [] : [{ key, expected, value }];
  });
}

function decode(records: Iterable<EncodedRecord>, revision: number) {
  return parseStoredState(
    JSON.stringify(
      joinState(
        [...records].map(([key, value]) => ({ key, value })),
        revision,
      ),
    ),
  );
}

/** The items named by `ids`, preferring the freshly decoded version of each. */
function inOrder<T extends Identified>(ids: string[], stored: T[] = [], fresh: T[] = []): T[] {
  const byId = new Map([...stored, ...fresh].map((item) => [item.id, item]));

  return ids.flatMap((id) => byId.get(id) ?? []);
}

async function credentials(uid: string) {
  const parsed = v.safeParse(
    v.object({ token: v.string(), url: v.string(), userId: v.literal(uid) }),
    await api("/api/convex/token"),
  );

  if (!parsed.success) {
    throw new Error("Your session changed. Sign in again.");
  }

  return { token: parsed.output.token, url: parsed.output.url };
}

const changeSchema = v.object({
  key: v.string(),
  expected: v.nullable(v.string()),
  value: v.nullable(v.string()),
});

function readQueue(key: string): Change[][] {
  const parsed = v.safeParse(v.array(v.unknown()), JSON.parse(localStorage.getItem(key) ?? "[]"));

  if (!parsed.success) {
    throw new Error("Invalid pending training edits");
  }

  return parsed.output.map((batchInput) => {
    const batch = v.safeParse(v.array(v.unknown()), batchInput);

    if (!batch.success) {
      throw new Error("Invalid pending training edits");
    }

    return batch.output.map((entry) => {
      const change = v.safeParse(changeSchema, entry);

      if (!change.success) {
        throw new Error("Invalid pending training edit");
      }

      return change.output;
    });
  });
}

export interface TrainingSyncDependencies {
  createClient: (url: string) => ConvexClient;
  credentials: typeof credentials;
}

const defaultDependencies: TrainingSyncDependencies = {
  createClient: (url) => new ConvexClient(url),
  credentials,
};

export class TrainingSync {
  private client: ConvexClient | undefined;
  private stop: (() => void) | undefined;
  private stopConnection: (() => void) | undefined;
  private problem: "error" | "conflict" | undefined;
  private closed = false;
  private queue: Change[][];
  private known = new Map<string, string>();
  // The last state decoded from `known`, and the keys edited since then.
  private decoded: ParsedAppStatePatch;
  private edited = new Set<string>();
  // The server revision `known` was built on. Undefined forces a download.
  private revision: number | undefined;
  // The newest revision the server has announced.
  private head = 0;
  private flushing: Promise<void> | undefined;
  private readonly key: string;
  private readonly uid: string;
  private readonly receive: (state: ParsedAppStatePatch) => void;
  private readonly failed: (cause: unknown) => void;
  private readonly status: (status: SyncStatus) => void;
  private readonly dependencies: TrainingSyncDependencies;
  constructor(
    uid: string,
    receive: (state: ParsedAppStatePatch) => void,
    failed: (cause: unknown) => void,
    status: (status: SyncStatus) => void = () => {},
    dependencies: TrainingSyncDependencies = defaultDependencies,
  ) {
    this.uid = uid;
    this.dependencies = dependencies;
    this.receive = receive;
    this.status = status;
    this.failed = (error) => {
      if (this.closed) {
        return;
      }

      this.problem =
        error instanceof Error && error.message.includes("CONFLICT") ? "conflict" : "error";
      this.publish();
      failed(error);
    };

    this.key = `gym_pending_convex:${uid}`;
    const cached = parseStoredState(localStorage.getItem(`gym_cache:${uid}`));
    this.known = new Map(splitState(cached ?? {}).map((row) => [row.key, row.value]));
    this.decoded = cached ?? {};
    // Pending edits shown before they are saved are cached with revision 0.
    this.revision = cached?._ts || undefined;
    this.queue = readQueue(this.key);

    for (const batch of this.queue) {
      this.applyLocally(batch);
    }
  }
  private applyLocally(changes: Change[]) {
    for (const change of changes) {
      this.edited.add(change.key);

      if (change.value === null) {
        this.known.delete(change.key);
      } else {
        this.known.set(change.key, change.value);
      }
    }
  }
  private publish() {
    if (this.closed) {
      return;
    }

    const online = navigator?.onLine !== false;
    const phase = !online ? "offline" : (this.problem ?? (this.queue.length ? "saving" : "saved"));
    this.status({ phase, pending: this.queue.length });
  }
  private showPending() {
    const state = decode(this.known, 0);

    if (state) {
      this.receive(state);
    }
  }
  async start() {
    if (this.queue.length) {
      this.showPending();
    }

    this.status({ phase: "loading", pending: this.queue.length });
    let initial;

    try {
      initial = await this.dependencies.credentials(this.uid);
    } catch (error) {
      this.failed(error);
      throw error;
    }

    if (this.closed) {
      return;
    }

    const client = this.dependencies.createClient(initial.url);
    this.client = client;
    this.stopConnection = client.subscribeToConnectionState((connection) => {
      if (this.closed || this.problem) {
        return;
      }

      if (!connection.isWebSocketConnected) {
        this.status({ phase: "offline", pending: this.queue.length });
      } else {
        this.publish();
      }
    });
    client.setAuth(async () =>
      this.closed ? null : (await this.dependencies.credentials(this.uid)).token,
    );
    this.stop = client.onUpdate(
      summary,
      {},
      (value) => {
        this.observe(value);

        if (!this.closed && !this.queue.length && this.revision !== this.head) {
          void this.flush().catch(this.failed);
        }
      },
      this.failed,
    );

    try {
      this.observe(await client.query(summary, {}));
      await this.flush();
    } catch (error) {
      this.failed(error);
      throw error;
    }
  }
  // eslint-disable-next-line anti-slop/no-unknown-parameters -- Convex subscription data is untrusted; anything but a valid summary counts as revision 0, which forces a download.
  private observe(value: unknown) {
    const parsed = v.safeParse(summarySchema, value);
    this.head = parsed.success ? (parsed.output.lastSync ?? 0) : 0;

    // Revisions only grow, so a lower one means the server data was replaced.
    if (this.revision !== undefined && this.head < this.revision) {
      this.revision = undefined;
    }
  }
  // eslint-disable-next-line anti-slop/no-unknown-parameters -- Functions deployed before this result existed return null, which is treated as an unknown revision.
  private advance(result: unknown) {
    const parsed = v.safeParse(committedSchema, result);

    // Another device wrote in between, so this copy is missing that change.
    this.revision =
      parsed.success && parsed.output.previous === this.revision
        ? parsed.output.revision
        : undefined;
  }
  // eslint-disable-next-line anti-slop/no-unknown-parameters -- Convex subscription data is untrusted; null resets state and every other value is immediately checked by parseStoredState before admission.
  private accept(value: unknown) {
    if (value === null) {
      this.known.clear();
      this.settle({}, 0);

      return;
    }

    const state = parseStoredState(JSON.stringify(value));

    if (!state) {
      throw new Error("Invalid training data from Convex");
    }

    this.known = new Map(splitState(state).map((row) => [row.key, row.value]));
    this.settle(state, state._ts);
  }
  private settle(state: ParsedAppStatePatch, revision: number | undefined) {
    this.decoded = state;
    this.edited.clear();
    this.receive(state);
    this.revision = revision;
    this.problem = undefined;
    this.publish();
  }
  // This device's own edits were the only change, so only those records are decoded
  // and checked. Everything else is carried over from the last decoded state.
  private acceptEdits(revision: number) {
    const records = new Map<string, string>();
    const orders = new Map<string, string[]>();

    for (const key of this.edited) {
      const value = this.known.get(key);
      const [kind, id] = [key.slice(0, key.indexOf("/")), key.slice(key.indexOf("/") + 1)];

      if (kind !== "field") {
        orders.set(kind === "order" ? id : kind, []);
      }

      if (kind !== "order" && value !== undefined) {
        records.set(key, value);
      }
    }

    for (const field of orders.keys()) {
      const ids = v.parse(
        v.array(v.string()),
        JSON.parse(this.known.get(`order/${field}`) ?? "[]"),
      );

      orders.set(field, ids);
      records.set(
        `order/${field}`,
        JSON.stringify(ids.filter((id) => records.has(`${field}/${id}`))),
      );
    }

    const fresh = decode(records, revision);

    if (!fresh) {
      throw new Error("Invalid training data from Convex");
    }

    const kept = Object.entries(this.decoded).filter(
      ([field]) => !this.edited.has(`field/${field}`),
    );

    const state: ParsedAppStatePatch = { ...Object.fromEntries(kept), ...fresh };
    const workouts = orders.get("workouts");
    const routines = orders.get("routines");
    const customEx = orders.get("customEx");

    if (workouts) {
      state.workouts = inOrder(workouts, this.decoded.workouts, fresh.workouts);
    }

    if (routines) {
      state.routines = inOrder(routines, this.decoded.routines, fresh.routines);
    }

    if (customEx) {
      state.customEx = inOrder(customEx, this.decoded.customEx, fresh.customEx);
    }

    // Decoding can drop or default a property, and `known` follows the decoded value.
    const encoded = new Map(splitState(fresh).map((row) => [row.key, row.value]));

    for (const key of this.edited) {
      const value = encoded.get(key);

      if (key.startsWith("order/")) {
        continue;
      }

      if (value === undefined) {
        this.known.delete(key);
      } else {
        this.known.set(key, value);
      }
    }

    this.settle(state, revision);
  }
  private persistQueue(next: Change[][]) {
    // A failed write must leave the live queue intact for retry or recovery.
    localStorage.setItem(this.key, JSON.stringify(next));
    this.queue = next;
  }
  enqueue(before: Partial<AppState>, after: Partial<AppState>) {
    const changes = changesBetween(before, after).map((change) => ({
      key: change.key,
      value: change.value,
      expected: this.known.get(change.key) ?? null,
    }));

    if (!changes.length) {
      return;
    }

    // Throw before admitting the edit or advancing its baseline if storage rejects it.
    this.persistQueue([...this.queue, changes]);

    this.applyLocally(changes);
    this.publish();

    if (this.client && !this.problem) {
      void this.flush().catch(this.failed);
    }
  }
  flush(): Promise<void> {
    if (this.flushing) {
      return this.flushing;
    }

    this.flushing = this.drain().then(
      (): Promise<void> | undefined => {
        this.flushing = undefined;

        // A change announced during the last download is not in it.
        const missed = this.revision !== undefined && this.head > this.revision;

        if ((this.queue.length || missed) && this.client && !this.closed) {
          return this.flush();
        }

        return undefined;
      },
      (cause: unknown) => {
        this.flushing = undefined;
        throw cause;
      },
    );

    return this.flushing;
  }
  private async drain() {
    const client = this.client;

    if (this.closed) {
      return;
    }

    if (!client) {
      if (this.queue.length) {
        throw new Error("Connect to save your pending edits before signing out.");
      }

      return;
    }

    const changes = this.queue[0];

    if (changes) {
      // Each batch assumes the preceding batch committed. flush drains the next batch after acknowledgment.
      const committed = await client.mutation(commit, { changes });

      if (this.closed) {
        return;
      }

      this.persistQueue(this.queue.slice(1));
      this.advance(committed);

      if (this.queue.length) {
        return;
      }
    }

    if (this.revision === undefined || this.head > this.revision) {
      const value = await client.query(snapshot, {});

      if (!this.closed && !this.queue.length) {
        this.accept(value);
      }
    } else if (changes) {
      this.acceptEdits(this.revision);
    } else {
      this.problem = undefined;
      this.publish();
    }
  }
  saveRecovery() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(this.queue, null, 2)], { type: "application/json" }),
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = "set-and-signal-pending-edits.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async conflicts(): Promise<SyncConflict[]> {
    if (!this.client) {
      throw new Error("Reconnect to review changes.");
    }

    const value: unknown = await this.client.query(snapshot, {});

    const remote = new Map(
      splitState(parseStoredState(JSON.stringify(value)) ?? {}).map((row) => [row.key, row.value]),
    );

    return (this.queue[0] ?? [])
      .filter((change) => {
        const current = remote.get(change.key) ?? null;

        return current !== change.expected && current !== change.value;
      })
      .map((change) => ({
        key: change.key,
        local: this.known.get(change.key) ?? null,
        remote: remote.get(change.key) ?? null,
      }));
  }
  async resolve(conflicts: SyncConflict[], choice: "local" | "remote") {
    // Retain both the original pending edits and the reviewed remote versions.
    localStorage.setItem(
      `${this.key}:recovery:${Date.now()}`,
      JSON.stringify({ queue: this.queue, conflicts }),
    );
    const reviewed = new Map(conflicts.map((conflict) => [conflict.key, conflict]));
    const seen = new Set<string>();

    const next = this.queue
      .map((batch) =>
        batch.flatMap((change) => {
          const conflict = reviewed.get(change.key);

          if (!conflict) {
            return [change];
          }

          if (choice === "remote") {
            return [];
          }

          if (seen.has(change.key)) {
            return [change];
          }

          seen.add(change.key);

          return [{ ...change, expected: conflict.remote }];
        }),
      )
      .filter((batch) => batch.length);

    this.persistQueue(next);
    // `known` still holds the local side of the edits just dropped.
    this.revision = undefined;
    this.problem = undefined;
    this.publish();

    try {
      await this.flush();
    } catch (error) {
      this.failed(error);
      throw error;
    }
  }
  async close() {
    this.closed = true;
    this.stop?.();
    this.stopConnection?.();
    await this.client?.close();
  }
}
