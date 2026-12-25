import {
  AQUARIUM_COMPANIONS,
  createAquariumStateFromRecords,
  defaultAquariumState,
  isAquariumZoneId,
  isCompanionId,
  isValidDateKey,
  MAX_EQUIPPED_COMPANIONS,
  reconcileAquariumProgress,
  syncAquariumForDates,
} from "./aquarium";
import {
  appReducer,
  createId,
  defaultReminderSettings,
  initialState,
  localDateKey,
} from "./appState";
import type {
  AppAction,
  AppLanguage,
  AppState,
  AquariumState,
  Container,
  DailyAquariumLog,
  DrinkRecord,
  ReminderSettings,
  UserProfile,
} from "./types";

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

export type PersistentAction = Exclude<AppAction, { type: "hydrate" | "reset" }>;

type AppStateBase = Omit<
  AppState,
  "language" | "reminderSettings" | "aquarium"
>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFinitePositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isUserProfile(value: unknown): value is UserProfile {
  if (!isObject(value)) return false;
  return (
    isFinitePositiveNumber(value.heightCm) &&
    isFinitePositiveNumber(value.weightKg) &&
    (value.goalMode === "formula" || value.goalMode === "custom") &&
    (value.customGoalMl === null || isFinitePositiveNumber(value.customGoalMl))
  );
}

function isContainer(value: unknown): value is Container {
  if (!isObject(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    isFinitePositiveNumber(value.volumeMl)
  );
}

function isDrinkRecord(value: unknown): value is DrinkRecord {
  if (!isObject(value)) return false;
  return (
    typeof value.id === "string" &&
    isFinitePositiveNumber(value.amountMl) &&
    typeof value.consumedAt === "string" &&
    Number.isFinite(new Date(value.consumedAt).getTime()) &&
    (value.containerId === null || typeof value.containerId === "string") &&
    typeof value.containerName === "string" &&
    typeof value.isDemo === "boolean" &&
    isFinitePositiveNumber(value.goalMlAtTime)
  );
}

function isTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  );
}

function isReminderSettings(value: unknown): value is ReminderSettings {
  if (!isObject(value)) return false;
  return (
    typeof value.enabled === "boolean" &&
    isTime(value.startTime) &&
    isTime(value.endTime) &&
    value.startTime < value.endTime &&
    (value.intervalMinutes === 30 ||
      value.intervalMinutes === 60 ||
      value.intervalMinutes === 90)
  );
}

function isAppLanguage(value: unknown): value is AppLanguage {
  return value === "en" || value === "zh-TW" || value === "th";
}

function isUniqueCompanionIdArray(value: unknown): value is string[] {
  if (!Array.isArray(value)) return false;
  const seen = new Set<string>();
  for (const item of value) {
    if (!isCompanionId(item) || seen.has(item)) return false;
    seen.add(item);
  }
  return true;
}

function isDailyAquariumLog(value: unknown): value is DailyAquariumLog {
  return (
    isObject(value) &&
    isFinitePositiveNumber(value.totalMl) &&
    isFinitePositiveNumber(value.goalMl)
  );
}

export function isAquariumState(value: unknown): value is AquariumState {
  if (!isObject(value)) return false;
  if (!isObject(value.dailyProgress)) return false;
  for (const [key, entry] of Object.entries(value.dailyProgress)) {
    if (!isValidDateKey(key) || !isDailyAquariumLog(entry)) return false;
  }
  return (
    isAquariumZoneId(value.activeZone) &&
    isUniqueCompanionIdArray(value.equippedCompanionIds) &&
    value.equippedCompanionIds.length <= MAX_EQUIPPED_COMPANIONS &&
    isUniqueCompanionIdArray(value.dismissedCompanionIds) &&
    typeof value.lastSeenUnlockedCount === "number" &&
    Number.isInteger(value.lastSeenUnlockedCount) &&
    value.lastSeenUnlockedCount >= 0 &&
    value.lastSeenUnlockedCount <= AQUARIUM_COMPANIONS.length
  );
}

function isAppStateBase(
  value: unknown,
): value is AppStateBase {
  if (!isObject(value)) return false;
  return (
    typeof value.isOnboarded === "boolean" &&
    (value.profile === null || isUserProfile(value.profile)) &&
    Array.isArray(value.containers) &&
    value.containers.every(isContainer) &&
    Array.isArray(value.records) &&
    value.records.every(isDrinkRecord) &&
    (!value.isOnboarded || (value.profile !== null && value.containers.length > 0))
  );
}

export function isAppState(value: unknown): value is AppState {
  if (!isAppStateBase(value)) return false;
  return (
    "language" in value &&
    isAppLanguage(value.language) &&
    "reminderSettings" in value &&
    isReminderSettings(value.reminderSettings) &&
    "aquarium" in value &&
    isAquariumState(value.aquarium)
  );
}

// One unreadable record must not lock the user out of all their other data.
function dropInvalidRecords(value: unknown): unknown {
  if (!isObject(value) || !Array.isArray(value.records)) return value;
  return { ...value, records: value.records.filter(isDrinkRecord) };
}

function knownCompanionIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter(isCompanionId))] : [];
}

// Keep every readable part of a damaged aquarium, then refill missing days from
// the drink records that are still available.
function repairAquariumState(
  value: unknown,
  records: readonly DrinkRecord[],
  profile: UserProfile | null,
): AquariumState {
  const source = isObject(value) ? value : {};
  const dailyProgress: Record<string, DailyAquariumLog> = {};
  if (isObject(source.dailyProgress)) {
    for (const [key, entry] of Object.entries(source.dailyProgress)) {
      if (isValidDateKey(key) && isDailyAquariumLog(entry)) {
        dailyProgress[key] = entry;
      }
    }
  }

  const missingDateKeys = records
    .map((record) => localDateKey(new Date(record.consumedAt)))
    .filter((key) => !(key in dailyProgress));
  const seenCount = source.lastSeenUnlockedCount;
  const refilled = syncAquariumForDates(
    {
      dailyProgress,
      activeZone: isAquariumZoneId(source.activeZone)
        ? source.activeZone
        : defaultAquariumState.activeZone,
      equippedCompanionIds: knownCompanionIds(
        source.equippedCompanionIds,
      ).slice(0, MAX_EQUIPPED_COMPANIONS),
      dismissedCompanionIds: knownCompanionIds(source.dismissedCompanionIds),
      lastSeenUnlockedCount:
        typeof seenCount === "number" && Number.isInteger(seenCount)
          ? seenCount
          : 0,
    },
    records,
    profile,
    missingDateKeys,
  );
  return reconcileAquariumProgress(refilled, refilled.dailyProgress);
}

function normalizeAppState(storedValue: unknown): AppState | null {
  const value = dropInvalidRecords(storedValue);
  if (!isAppStateBase(value)) return null;
  const reminderSettings = "reminderSettings" in value
    ? value.reminderSettings
    : defaultReminderSettings;
  if (!isReminderSettings(reminderSettings)) return null;

  const cleanedRecords = value.records.filter((record) => !record.isDemo);
  let aquarium: AquariumState;
  if ("aquarium" in value) {
    aquarium = isAquariumState(value.aquarium)
      ? value.aquarium
      : repairAquariumState(value.aquarium, cleanedRecords, value.profile);
  } else {
    aquarium = createAquariumStateFromRecords(cleanedRecords, value.profile);
  }

  return {
    isOnboarded: value.isOnboarded,
    profile: value.profile,
    containers: value.containers,
    records: cleanedRecords,
    language:
      "language" in value && isAppLanguage(value.language)
        ? value.language
        : "zh-TW",
    reminderSettings,
    aquarium,
  };
}

export function pruneExpiredRecords(
  records: DrinkRecord[],
  now = new Date(),
): DrinkRecord[] {
  const earliest = new Date(now);
  earliest.setHours(0, 0, 0, 0);
  earliest.setDate(earliest.getDate() - 6);
  const latestTime = now.getTime();

  return records.filter((record) => {
    const consumedTime = new Date(record.consumedAt).getTime();
    return consumedTime >= earliest.getTime() && consumedTime <= latestTime;
  });
}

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
    request.onerror = () => reject(request.error ?? new StorageError("open_failed"));
    request.onblocked = () => {
      blocked = true;
      reject(new StorageError("upgrade_blocked"));
    };
  });
}

function metadata(stored: StoredState | undefined) {
  const revision = stored?.revision;
  return {
    revision: typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0
      ? revision : 0,
    resetId: typeof stored?.resetId === "string" ? stored.resetId : "legacy",
  };
}

function snapshotFromStored(stored: StoredState | undefined): AppSnapshot {
  if (!stored || stored.value === null) return { state: null, ...metadata(stored) };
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
      transaction.onabort = () => reject(failure ?? transaction.error ?? new StorageError("save_failed"));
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
    if (stored && JSON.stringify(stored.value) !== JSON.stringify(snapshot.state)) {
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
