import {
  AQUARIUM_COMPANIONS,
  isAquariumZoneId,
  isCompanionId,
  MAX_EQUIPPED_COMPANIONS,
} from "../aquarium";
import type {
  AppState,
  AquariumState,
  Container,
  DailyAquariumLog,
  DrinkRecord,
  ReminderSettings,
  UserProfile,
} from "../types";
import { isValidDateKey } from "../utils/date";
import {
  isAppLanguage,
  isFinitePositiveNumber,
  isObject,
} from "../utils/validation";

export type AppStateBase = Omit<
  AppState,
  "language" | "reminderSettings" | "aquarium"
>;

export function isUserProfile(value: unknown): value is UserProfile {
  if (!isObject(value)) return false;
  return (
    isFinitePositiveNumber(value.heightCm) &&
    isFinitePositiveNumber(value.weightKg) &&
    (value.goalMode === "formula" || value.goalMode === "custom") &&
    (value.customGoalMl === null || isFinitePositiveNumber(value.customGoalMl))
  );
}

export function isContainer(value: unknown): value is Container {
  if (!isObject(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    isFinitePositiveNumber(value.volumeMl)
  );
}

export function isDrinkRecord(value: unknown): value is DrinkRecord {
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
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isReminderSettings(value: unknown): value is ReminderSettings {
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

function isUniqueCompanionIdArray(value: unknown): value is string[] {
  if (!Array.isArray(value)) return false;
  const seen = new Set<string>();
  for (const item of value) {
    if (!isCompanionId(item) || seen.has(item)) return false;
    seen.add(item);
  }
  return true;
}

export function isDailyAquariumLog(value: unknown): value is DailyAquariumLog {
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

export function isAppStateBase(value: unknown): value is AppStateBase {
  if (!isObject(value)) return false;
  return (
    typeof value.isOnboarded === "boolean" &&
    (value.profile === null || isUserProfile(value.profile)) &&
    Array.isArray(value.containers) &&
    value.containers.every(isContainer) &&
    Array.isArray(value.records) &&
    value.records.every(isDrinkRecord) &&
    (!value.isOnboarded ||
      (value.profile !== null && value.containers.length > 0))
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
