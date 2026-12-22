import type {
  AquariumState,
  AquariumZoneId,
  DailyAquariumLog,
  DrinkRecord,
  UserProfile,
} from "./types";

export const MAX_EQUIPPED_COMPANIONS = 6;

export type AquariumZoneDefinition = {
  id: AquariumZoneId;
  requiredCompanions: number;
  /** 水彩海底場景背景圖路徑（900×675 WebP） */
  backdropImage: string;
};

export const AQUARIUM_ZONES: readonly AquariumZoneDefinition[] = [
  {
    id: "sunlit_shallows",
    requiredCompanions: 0,
    backdropImage: "art/zones/sunlit_shallows.webp",
  },
  {
    id: "pastel_coral",
    requiredCompanions: 3,
    backdropImage: "art/zones/pastel_coral.webp",
  },
  {
    id: "emerald_kelp",
    requiredCompanions: 6,
    backdropImage: "art/zones/emerald_kelp.webp",
  },
  {
    id: "aurora_abyss",
    requiredCompanions: 9,
    backdropImage: "art/zones/aurora_abyss.webp",
  },
] as const;

export type AquariumCompanionId =
  | "gray_shark_cat"
  | "clownfish_cat"
  | "turtle_cat"
  | "octopus_cat"
  | "orca_cat"
  | "otter_cat"
  | "seal_cat"
  | "penguin_cat"
  | "manta_cat"
  | "dolphin_cat"
  | "narwhal_cat"
  | "aurora_whale_cat";

export type AquariumCompanionDefinition = {
  id: AquariumCompanionId;
  requiredDays: number;
  image: string;
};

/**
 * 全部 12 隻海洋頭套貓咪皆為多變動作去背水彩實圖 WebP（384×384 透明背景）。
 */
export const AQUARIUM_COMPANIONS: readonly AquariumCompanionDefinition[] = [
  {
    id: "gray_shark_cat",
    requiredDays: 1,
    image: "art/companions/gray_shark_cat.webp",
  },
  {
    id: "clownfish_cat",
    requiredDays: 3,
    image: "art/companions/clownfish_cat.webp",
  },
  {
    id: "turtle_cat",
    requiredDays: 5,
    image: "art/companions/turtle_cat.webp",
  },
  {
    id: "octopus_cat",
    requiredDays: 7,
    image: "art/companions/octopus_cat.webp",
  },
  {
    id: "orca_cat",
    requiredDays: 9,
    image: "art/companions/orca_cat.webp",
  },
  {
    id: "otter_cat",
    requiredDays: 12,
    image: "art/companions/otter_cat.webp",
  },
  {
    id: "seal_cat",
    requiredDays: 15,
    image: "art/companions/seal_cat.webp",
  },
  {
    id: "penguin_cat",
    requiredDays: 18,
    image: "art/companions/penguin_cat.webp",
  },
  {
    id: "manta_cat",
    requiredDays: 21,
    image: "art/companions/manta_cat.webp",
  },
  {
    id: "dolphin_cat",
    requiredDays: 24,
    image: "art/companions/dolphin_cat.webp",
  },
  {
    id: "narwhal_cat",
    requiredDays: 27,
    image: "art/companions/narwhal_cat.webp",
  },
  {
    id: "aurora_whale_cat",
    requiredDays: 30,
    image: "art/companions/aurora_whale_cat.webp",
  },
] as const;

const ZONE_ID_SET = new Set<string>(AQUARIUM_ZONES.map((zone) => zone.id));
const COMPANION_ID_SET = new Set<string>(
  AQUARIUM_COMPANIONS.map((companion) => companion.id),
);

export const defaultAquariumState: AquariumState = {
  dailyProgress: {},
  activeZone: "sunlit_shallows",
  equippedCompanionIds: [],
  dismissedCompanionIds: [],
  lastSeenUnlockedCount: 0,
};

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKeyLocal(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function shiftDateKey(key: string, deltaDays: number): string {
  const date = parseDateKeyLocal(key);
  date.setDate(date.getDate() + deltaDays);
  return toLocalDateKey(date);
}

function fallbackDailyGoal(profile: UserProfile | null): number {
  if (!profile) return 2000;
  if (profile.goalMode === "custom" && profile.customGoalMl) {
    return Math.round(profile.customGoalMl);
  }
  return Math.round((profile.heightCm + profile.weightKg) * 10);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const parsed = parseDateKeyLocal(key);
  return Number.isFinite(parsed.getTime()) && toLocalDateKey(parsed) === key;
}

export function isAquariumZoneId(value: unknown): value is AquariumZoneId {
  return typeof value === "string" && ZONE_ID_SET.has(value);
}

export function isCompanionId(value: unknown): value is AquariumCompanionId {
  return typeof value === "string" && COMPANION_ID_SET.has(value);
}

export function getCompanionById(
  id: string,
): AquariumCompanionDefinition | undefined {
  return AQUARIUM_COMPANIONS.find((companion) => companion.id === id);
}

export function getZoneById(
  id: AquariumZoneId,
): AquariumZoneDefinition {
  return (
    AQUARIUM_ZONES.find((zone) => zone.id === id) ?? AQUARIUM_ZONES[0]
  );
}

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
  const todayKey = toLocalDateKey(now);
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
  const todayKey = toLocalDateKey(now);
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
          Number.isFinite(parsed.getTime()) && toLocalDateKey(parsed) === dateKey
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
        : aquarium.dailyProgress[dateKey]?.goalMl ?? fallbackDailyGoal(profile);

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
    .map((date) => toLocalDateKey(date));

  return syncAquariumForDates(
    defaultAquariumState,
    records,
    profile,
    dateKeys,
  );
}
