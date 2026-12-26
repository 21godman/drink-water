import { appReducer, createId, initialState } from "../appState";
import type { AppAction, AppState } from "../types";
import { normalizeAppState, pruneExpiredRecords } from "./migration";
import { isDrinkRecord } from "./validation";

const DATABASE_NAME = "drink-water";
// Older clients must reload before they can write again. Version 2 clients erase
// the aquarium field, so bump this whenever older code would lose data.
const DATABASE_VERSION = 3;
const STORE_NAME = "app-state";
const STATE_KEY = "current";

type StoredState = {
  key: typeof STATE_KEY;
  value: unknown;
  revision?: number;
  resetId?: string;
};

export type AppSnapshot = {
  state: AppState | null;
  revision: number;
  resetId: string;
};

export type StorageErrorCode =
  | "open_failed"
  | "upgrade_blocked"
  | "invalid_format"
  | "save_failed"
  | "load_failed"
  | "clear_failed";

export class StorageError extends Error {
  readonly code: StorageErrorCode;

  constructor(code: StorageErrorCode) {
    super(code);
    this.name = "StorageError";
    this.code = code;
  }
}

export type PersistentAction = Exclude<
  AppAction,
  { type: "hydrate" | "reset" }
>;

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    let blocked = false;
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      if (blocked) database.close();
      else resolve(database);
    };
    request.onerror = () =>
      reject(request.error ?? new StorageError("open_failed"));
    request.onblocked = () => {
      blocked = true;
      reject(new StorageError("upgrade_blocked"));
    };
  });
}

function metadata(stored: StoredState | undefined) {
  const revision = stored?.revision;
  return {
    revision:
      typeof revision === "number" &&
      Number.isSafeInteger(revision) &&
      revision >= 0
        ? revision
        : 0,
    resetId: typeof stored?.resetId === "string" ? stored.resetId : "legacy",
  };
}

function snapshotFromStored(stored: StoredState | undefined): AppSnapshot {
  if (!stored || stored.value === null) {
    return { state: null, ...metadata(stored) };
  }
  const state = normalizeAppState(stored.value);
  if (!state) throw new StorageError("invalid_format");
  return {
    state: { ...state, records: pruneExpiredRecords(state.records) },
    ...metadata(stored),
  };
}

// Keep read/reduce/write in the same IndexedDB transaction. No network or
// other asynchronous work may run inside the request success handler.
async function updateSnapshot(
  update: (stored: StoredState | undefined) => AppSnapshot,
): Promise<AppSnapshot> {
  const database = await openDatabase();
  try {
    return await new Promise<AppSnapshot>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(STATE_KEY);
      let result: AppSnapshot;
      let failure: unknown;
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => {
        // Reject on abort, when rollback is complete and retry is safe.
      };
      transaction.onabort = () =>
        reject(failure ?? transaction.error ?? new StorageError("save_failed"));
      request.onsuccess = () => {
        try {
          const stored = request.result as StoredState | undefined;
          result = update(stored);
          const next: StoredState = {
            key: STATE_KEY,
            value: result.state,
            revision: result.revision,
            resetId: result.resetId,
          };
          if (JSON.stringify(stored) !== JSON.stringify(next)) store.put(next);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  } finally {
    database.close();
  }
}

export function loadAppSnapshot(): Promise<AppSnapshot> {
  return updateSnapshot((stored) => {
    const snapshot = snapshotFromStored(stored);
    // Persist pruning and legacy normalization without overwriting newer data.
    if (
      stored &&
      JSON.stringify(stored.value) !== JSON.stringify(snapshot.state)
    ) {
      snapshot.revision += 1;
    }
    return snapshot;
  });
}

export async function loadAppState(): Promise<AppState | null> {
  return (await loadAppSnapshot()).state;
}

function hasStorableRecord(action: PersistentAction): boolean {
  return (
    (action.type !== "addRecord" && action.type !== "updateRecord") ||
    isDrinkRecord(action.record)
  );
}

export function commitAppActions(
  actions: readonly PersistentAction[],
  expectedResetId: string,
): Promise<AppSnapshot> {
  return updateSnapshot((stored) => {
    const snapshot = snapshotFromStored(stored);
    // A clear in another tab invalidates every operation from the old session.
    if (snapshot.resetId !== expectedResetId) return snapshot;
    const state = actions
      .filter(hasStorableRecord)
      .reduce(appReducer, snapshot.state ?? initialState);
    return {
      ...snapshot,
      state: { ...state, records: pruneExpiredRecords(state.records) },
      revision: snapshot.revision + 1,
    };
  });
}

// Snapshot replacement is only for fixtures/import setup. Live UI writes must
// use commitAppActions so a stale tab cannot overwrite another tab's changes.
export async function saveAppState(state: AppState): Promise<void> {
  await updateSnapshot((stored) => ({
    ...metadata(stored),
    state: { ...state, records: pruneExpiredRecords(state.records) },
    revision: metadata(stored).revision + 1,
  }));
}

export function clearAppSnapshot(): Promise<AppSnapshot> {
  // A tombstone keeps only counters and a random reset marker, no user data.
  // It also permits clearing a malformed legacy snapshot.
  return updateSnapshot((stored) => ({
    state: null,
    revision: metadata(stored).revision + 1,
    resetId: createId("reset"),
  }));
}

export async function clearAppState(): Promise<void> {
  await clearAppSnapshot();
}
