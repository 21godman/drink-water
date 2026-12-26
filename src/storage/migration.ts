import {
  createAquariumStateFromRecords,
  defaultAquariumState,
  isAquariumZoneId,
  isCompanionId,
  MAX_EQUIPPED_COMPANIONS,
  reconcileAquariumProgress,
  syncAquariumForDates,
} from "../aquarium";
import { defaultReminderSettings } from "../appState";
import type {
  AppState,
  AquariumState,
  DailyAquariumLog,
  DrinkRecord,
  UserProfile,
} from "../types";
import {
  getRetentionBounds,
  isValidDateKey,
  localDateKey,
} from "../utils/date";
import { isAppLanguage, isObject } from "../utils/validation";
import {
  isAppStateBase,
  isAquariumState,
  isDailyAquariumLog,
  isDrinkRecord,
  isReminderSettings,
} from "./validation";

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

export function normalizeAppState(storedValue: unknown): AppState | null {
  const value = dropInvalidRecords(storedValue);
  if (!isAppStateBase(value)) return null;
  const reminderSettings =
    "reminderSettings" in value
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
  const { earliest, latest } = getRetentionBounds(now);
  const earliestTime = earliest.getTime();
  const latestTime = latest.getTime();

  return records.filter((record) => {
    const consumedTime = new Date(record.consumedAt).getTime();
    return consumedTime >= earliestTime && consumedTime <= latestTime;
  });
}
