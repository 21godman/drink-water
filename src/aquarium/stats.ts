import type {
  AquariumState,
  AquariumZoneId,
  DailyAquariumLog,
} from "../types";
import { localDateKey, shiftDateKey } from "../utils/date";
import {
  AQUARIUM_COMPANIONS,
  AQUARIUM_ZONES,
  defaultAquariumState,
  type AquariumCompanionDefinition,
  type AquariumZoneDefinition,
} from "./catalog";

export type AquariumStats = {
  completedDays: number;
  lifetimeMl: number;
  currentStreak: number;
  bestStreak: number;
  todayKey: string;
  todayCompleted: boolean;
  unlockedCompanions: AquariumCompanionDefinition[];
  unlockedCompanionIds: Set<string>;
  nextCompanion: AquariumCompanionDefinition | null;
  remainingDaysForNext: number;
  unlockedZones: AquariumZoneDefinition[];
  unlockedZoneIds: Set<AquariumZoneId>;
  /** 目前可顯示的場景；使用者選的場景尚未解鎖時退回白沙貝殼 */
  activeZone: AquariumZoneId;
  hasNewUnlock: boolean;
};

export function getCompletedDayKeys(
  dailyProgress: Record<string, DailyAquariumLog>,
): string[] {
  return Object.entries(dailyProgress)
    .filter(([, log]) => log.goalMl > 0 && log.totalMl >= log.goalMl)
    .map(([key]) => key)
    .sort();
}

export function getLoggedDayKeys(
  dailyProgress: Record<string, DailyAquariumLog>,
): string[] {
  return Object.entries(dailyProgress)
    .filter(([, log]) => log.totalMl > 0)
    .map(([key]) => key)
    .sort();
}

export function computeStreaks(
  dailyProgress: Record<string, DailyAquariumLog>,
  now: Date = new Date(),
): { currentStreak: number; bestStreak: number } {
  const loggedKeys = getLoggedDayKeys(dailyProgress);
  if (!loggedKeys.length) {
    return { currentStreak: 0, bestStreak: 0 };
  }

  let bestStreak = 0;
  let running = 0;
  let prevKey: string | null = null;
  for (const key of loggedKeys) {
    if (prevKey && shiftDateKey(prevKey, 1) === key) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestStreak) bestStreak = running;
    prevKey = key;
  }

  const loggedSet = new Set(loggedKeys);
  const todayKey = localDateKey(now);
  const yesterdayKey = shiftDateKey(todayKey, -1);

  let cursor: string | null = null;
  if (loggedSet.has(todayKey)) {
    cursor = todayKey;
  } else if (loggedSet.has(yesterdayKey)) {
    cursor = yesterdayKey;
  }

  let currentStreak = 0;
  while (cursor && loggedSet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  return { currentStreak, bestStreak };
}

export function computeAquariumStats(
  aquarium: AquariumState,
  now: Date = new Date(),
): AquariumStats {
  const completedKeys = getCompletedDayKeys(aquarium.dailyProgress);
  const completedDays = completedKeys.length;
  const lifetimeMl = Object.values(aquarium.dailyProgress).reduce(
    (sum, log) => sum + (log.totalMl > 0 ? log.totalMl : 0),
    0,
  );
  const { currentStreak, bestStreak } = computeStreaks(
    aquarium.dailyProgress,
    now,
  );
  const todayKey = localDateKey(now);
  const todayLog = aquarium.dailyProgress[todayKey];
  const todayCompleted = Boolean(
    todayLog && todayLog.goalMl > 0 && todayLog.totalMl >= todayLog.goalMl,
  );

  const unlockedCompanions = AQUARIUM_COMPANIONS.filter(
    (companion) => completedDays >= companion.requiredDays,
  );
  const unlockedCompanionIds = new Set<string>(
    unlockedCompanions.map((companion) => companion.id),
  );
  const nextCompanion =
    AQUARIUM_COMPANIONS.find(
      (companion) => completedDays < companion.requiredDays,
    ) ?? null;
  const remainingDaysForNext = nextCompanion
    ? Math.max(nextCompanion.requiredDays - completedDays, 0)
    : 0;

  const unlockedZones = AQUARIUM_ZONES.filter(
    (zone) => unlockedCompanions.length >= zone.requiredCompanions,
  );
  const unlockedZoneIds = new Set<AquariumZoneId>(
    unlockedZones.map((zone) => zone.id),
  );
  const activeZone = unlockedZoneIds.has(aquarium.activeZone)
    ? aquarium.activeZone
    : defaultAquariumState.activeZone;
  const hasNewUnlock =
    unlockedCompanions.length > aquarium.lastSeenUnlockedCount;

  return {
    completedDays,
    lifetimeMl,
    currentStreak,
    bestStreak,
    todayKey,
    todayCompleted,
    unlockedCompanions,
    unlockedCompanionIds,
    nextCompanion,
    remainingDaysForNext,
    unlockedZones,
    unlockedZoneIds,
    activeZone,
    hasNewUnlock,
  };
}

export function computeNextCompanionProgress(stats: AquariumStats): number {
  if (!stats.nextCompanion) return 100;
  const nextIndex = AQUARIUM_COMPANIONS.findIndex(
    (companion) => companion.id === stats.nextCompanion?.id,
  );
  const previousThreshold =
    nextIndex > 0 ? AQUARIUM_COMPANIONS[nextIndex - 1].requiredDays : 0;
  return Math.max(
    0,
    Math.min(
      100,
      Math.round(
        ((stats.completedDays - previousThreshold) /
          Math.max(stats.nextCompanion.requiredDays - previousThreshold, 1)) *
          100,
      ),
    ),
  );
}
