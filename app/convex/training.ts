import pMap from "p-map";
import * as validation from "valibot";
import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { canonical, joinState, splitState } from "@set-and-signal/training/state";
import { safeParse } from "valibot";
import { appStatePatch } from "../src/shared/lib/schemas";
import type { Infer } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";

// A commit can contain 2,000 changes. Bound outstanding IO within each transaction.
const recordConcurrency = { concurrency: 32 };

async function owner(ctx: QueryCtx | MutationCtx, service = false) {
  const identity = await ctx.auth.getUserIdentity();

  if (!identity || (service && identity.service !== true)) {
    throw new ConvexError("Unauthorized");
  }

  return identity.subject;
}

function profileFor(ctx: QueryCtx | MutationCtx, uid: string) {
  return ctx.db
    .query("profiles")
    .withIndex("by_owner", (q) => q.eq("owner", uid))
    .unique();
}

function recordFor(ctx: QueryCtx | MutationCtx, uid: string, key: string) {
  return ctx.db
    .query("records")
    .withIndex("by_owner_key", (q) => q.eq("owner", uid).eq("key", key))
    .unique();
}

async function load(ctx: QueryCtx | MutationCtx, uid: string) {
  const [profile, records] = await Promise.all([
    profileFor(ctx, uid),
    ctx.db
      .query("records")
      .withIndex("by_owner_key", (q) => q.eq("owner", uid))
      .collect(),
  ]);

  return { profile, records };
}

export const snapshot = query({
  args: {},
  handler: async (ctx) => {
    const { profile, records } = await load(ctx, await owner(ctx));

    return profile ? joinState(records, profile.revision) : null;
  },
});

// Browsers load the whole snapshot through appStatePatch, so a single record it
// rejects hides the entire profile. Browser commits and server replacements
// therefore admit only records that schema accepts.
function checkRecord(key: string, encoded: string) {
  const value: unknown = JSON.parse(encoded);

  if (canonical(value) !== encoded) {
    throw new ConvexError("Invalid record encoding");
  }

  const slash = key.indexOf("/");
  const kind = key.slice(0, slash);
  const id = key.slice(slash + 1);

  if (kind === "order") {
    if (
      !["workouts", "routines", "customEx"].includes(id) ||
      !Array.isArray(value) ||
      value.some((item) => !validation.is(validation.string(), item)) ||
      new Set(value).size !== value.length
    ) {
      throw new ConvexError("Invalid order");
    }

    return;
  }

  if (kind === "field" && ["workouts", "routines", "customEx"].includes(id)) {
    throw new ConvexError("Use record changes");
  }

  const patch = kind === "field" ? { [id]: value } : { [kind]: [value] };

  if (
    !safeParse(appStatePatch, patch).success ||
    (kind !== "field" && !validation.is(validation.object({ id: validation.literal(id) }), value))
  ) {
    throw new ConvexError(`Invalid training record: ${key}`);
  }
}

const changeValidator = v.object({
  key: v.string(),
  expected: v.union(v.string(), v.null()),
  value: v.union(v.string(), v.null()),
});

type RecordChange = Infer<typeof changeValidator>;

function validateChangeKeys(changes: RecordChange[]) {
  if (changes.length > 2000) {
    throw new ConvexError("Too many changes");
  }

  const seen = new Set<string>();

  for (const change of changes) {
    if (
      seen.has(change.key) ||
      !/^(field|order|workouts|routines|customEx)\/.+/.test(change.key) ||
      change.key === "field/active" ||
      change.key === "field/_ts"
    ) {
      throw new ConvexError("Invalid change");
    }

    seen.add(change.key);
  }
}

// The result tells a browser whether its copy was current when it saved: when
// `previous` is the revision it already holds, it can keep its own copy instead
// of downloading the whole history again.
export const commit = mutation({
  args: { changes: v.array(changeValidator), operationId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const uid = await owner(ctx);

    if (args.operationId) {
      if (args.operationId.length > 200) throw new ConvexError("Invalid operation identity");

      const applied = await ctx.db
        .query("operations")
        .withIndex("by_owner_id", (q) => q.eq("owner", uid).eq("id", args.operationId!))
        .unique();

      if (applied) return null;
    }

    validateChangeKeys(args.changes);

    const [profile, rows] = await Promise.all([
      profileFor(ctx, uid),
      pMap(args.changes, ({ key }) => recordFor(ctx, uid, key), recordConcurrency),
    ]);

    const previous = profile?.revision ?? 0;

    const pending = args.changes.flatMap((change, index) => {
      const row = rows[index];
      const current = row?.value ?? null;

      // A retried write whose response was lost is already successful.
      if (current === change.value) {
        return [];
      }

      if (current !== change.expected) {
        throw new ConvexError({ code: "CONFLICT", key: change.key });
      }

      if (change.value !== null) {
        checkRecord(change.key, change.value);
      }

      return [{ change, row }];
    });

    await pMap(
      pending,
      async ({ change, row }) => {
        if (change.value === null) {
          if (row) {
            await ctx.db.delete(row._id);
          }
        } else if (row) {
          await ctx.db.patch(row._id, { value: change.value });
        } else {
          await ctx.db.insert("records", { owner: uid, key: change.key, value: change.value });
        }
      },
      recordConcurrency,
    );

    if (args.operationId) await ctx.db.insert("operations", { owner: uid, id: args.operationId });

    if (!pending.length) {
      return { previous, revision: previous };
    }

    const revision = Math.max(Date.now(), previous + 1);

    if (profile) {
      await ctx.db.patch(profile._id, { revision });
    } else {
      await ctx.db.insert("profiles", { owner: uid, revision });
    }

    return { previous, revision };
  },
});

// Go's existing typed mutations use a compare-and-swap at this boundary.
// Only a server-issued service identity can replace a snapshot.
export const replace = mutation({
  args: {
    state: v.string(),
    expected: v.union(v.number(), v.null()),
  },
  handler: async (ctx, args) => {
    const uid = await owner(ctx, true);
    const { profile, records } = await load(ctx, uid);

    if (args.expected !== null && (profile?.revision ?? 0) !== args.expected) {
      return false;
    }

    const state: unknown = JSON.parse(args.state);

    if (Array.isArray(state) || !validation.is(validation.object({}), state)) {
      throw new ConvexError("State must be an object");
    }

    const next = new Map(splitState(state).map((row) => [row.key, row.value]));
    const stored = new Map(records.map((row) => [row.key, row.value]));

    // Unchanged legacy records stay as they are; every new or edited one must load in a browser.
    for (const [key, value] of next) {
      const before = stored.get(key);

      if (before === value) continue;

      // Go omits a null routineId when serializing legacy workouts. Allow only
      // this lossless normalization, not arbitrary edits to an invalid record.
      if (before !== undefined && key.startsWith("workouts/")) {
        const old: unknown = JSON.parse(before);

        if (validation.is(validation.looseObject({ routineId: validation.null() }), old)) {
          const { routineId: _ignored, ...rest } = old;

          if (canonical(rest) === value) continue;
        }
      }

      checkRecord(key, value);
    }

    await pMap(
      records,
      async (row) => {
        const value = next.get(row.key);

        if (value === undefined) {
          await ctx.db.delete(row._id);
        } else if (row.value !== value) {
          await ctx.db.patch(row._id, { value });
        }
      },
      recordConcurrency,
    );
    const additions = [...next].filter(([key]) => !stored.has(key));
    await pMap(
      additions,
      ([key, value]) => ctx.db.insert("records", { owner: uid, key, value }),
      recordConcurrency,
    );
    const revision = Math.max(Date.now(), (profile?.revision ?? 0) + 1);

    if (profile) {
      await ctx.db.patch(profile._id, { revision });
    } else {
      await ctx.db.insert("profiles", { owner: uid, revision });
    }

    return true;
  },
});

export const summary = query({
  args: {},
  handler: async (ctx) => {
    const uid = await owner(ctx);

    const [profile, order] = await Promise.all([
      profileFor(ctx, uid),
      recordFor(ctx, uid, "order/workouts"),
    ]);

    const ids = order
      ? validation.parse(validation.array(validation.string()), JSON.parse(order.value))
      : [];

    const lastId = ids.at(-1);
    const last = lastId ? await recordFor(ctx, uid, `workouts/${lastId}`) : null;

    const workout = last
      ? validation.parse(
          validation.object({ d: validation.nullish(validation.string()) }),
          JSON.parse(last.value),
        )
      : null;

    return {
      workouts: ids.length,
      lastWorkout: workout?.d ?? null,
      lastSync: profile?.revision ?? null,
    };
  },
});
