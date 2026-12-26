import { getDailyGoal } from "../domain/hydration";
import type {
  AquariumState,
  DailyAquariumLog,
  DrinkRecord,
  UserProfile,
} from "../types";
import { isValidDateKey, localDateKey } from "../utils/date";
import {
  AQUARIUM_COMPANIONS,
  defaultAquariumState,
  MAX_EQUIPPED_COMPANIONS,
  type AquariumCompanionDefinition,
} from "./catalog";
import { computeAquariumStats, getCompletedDayKeys } from "./stats";

export function reconcileAquariumProgress(
  aquarium: AquariumState,
  dailyProgress: Record<string, DailyAquariumLog>,
): AquariumState {
  const completedDays = getCompletedDayKeys(dailyProgress).length;
  const unlocked = AQUARIUM_COMPANIONS.filter(
    (companion) => completedDays >= companion.requiredDays,
  );
  const unlockedSet = new Set<string>(unlocked.map((companion) => companion.id));
  const dismissedSet = new Set<string>(aquarium.dismissedCompanionIds);

  const nextEquipped = aquarium.equippedCompanionIds.filter((id) =>
    unlockedSet.has(id),
  );
  for (const companion of unlocked) {
    if (nextEquipped.length >= MAX_EQUIPPED_COMPANIONS) break;
    if (
      !nextEquipped.includes(companion.id) &&
      !dismissedSet.has(companion.id)
    ) {
      nextEquipped.push(companion.id);
    }
  }

  const lastSeenUnlockedCount = Math.min(
    Math.max(0, aquarium.lastSeenUnlockedCount),
    unlocked.length,
  );

  return {
    dailyProgress,
    // Keep these choices even while locked, so they return after a correction.
    // computeAquariumStats picks a zone that is safe to show.
    activeZone: aquarium.activeZone,
    equippedCompanionIds: nextEquipped,
    dismissedCompanionIds: aquarium.dismissedCompanionIds,
    lastSeenUnlockedCount,
  };
}

export function syncAquariumForDates(
  aquarium: AquariumState,
  records: readonly DrinkRecord[],
  profile: UserProfile | null,
  affectedDateKeys: readonly string[],
): AquariumState {
  const uniqueKeys = [...new Set(affectedDateKeys.filter(isValidDateKey))];
  if (!uniqueKeys.length) return aquarium;

  const nextProgress: Record<string, DailyAquariumLog> = {
    ...aquarium.dailyProgress,
  };

  for (const dateKey of uniqueKeys) {
    const dayRecords = records
      .filter((record) => {
        if (record.isDemo) return false;
        const parsed = new Date(record.consumedAt);
        return (
          Number.isFinite(parsed.getTime()) && localDateKey(parsed) === dateKey
        );
      })
      .sort(
        (first, second) =>
          new Date(first.consumedAt).getTime() -
          new Date(second.consumedAt).getTime(),
      );

    const totalMl = dayRecords.reduce(
      (sum, record) => sum + record.amountMl,
      0,
    );
    if (!dayRecords.length || totalMl <= 0) {
      delete nextProgress[dateKey];
      continue;
    }

    const goalMl =
      dayRecords[0].goalMlAtTime > 0
        ? dayRecords[0].goalMlAtTime
        : aquarium.dailyProgress[dateKey]?.goalMl ??
          (profile ? getDailyGoal(profile) : 2000);

    nextProgress[dateKey] = { totalMl, goalMl };
  }

  return reconcileAquariumProgress(aquarium, nextProgress);
}

export function createAquariumStateFromRecords(
  records: readonly DrinkRecord[],
  profile: UserProfile | null,
): AquariumState {
  const dateKeys = records
    .filter((record) => !record.isDemo)
    .map((record) => new Date(record.consumedAt))
    .filter((date) => Number.isFinite(date.getTime()))
    .map((date) => localDateKey(date));

  return syncAquariumForDates(
    defaultAquariumState,
    records,
    profile,
    dateKeys,
  );
}

export function findNewlyUnlockedCompanion(
  aquarium: AquariumState,
  records: readonly DrinkRecord[],
  profile: UserProfile | null,
  newRecord: DrinkRecord,
  now: Date = new Date(),
): AquariumCompanionDefinition | undefined {
  const beforeStats = computeAquariumStats(aquarium, now);
  const nextAquarium = syncAquariumForDates(
    aquarium,
    [...records, newRecord],
    profile,
    [localDateKey(new Date(newRecord.consumedAt))],
  );
  const afterStats = computeAquariumStats(nextAquarium, now);
  return afterStats.unlockedCompanions.find(
    (companion) => !beforeStats.unlockedCompanionIds.has(companion.id),
  );
}
