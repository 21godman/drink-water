import type {
  AppState,
  CatMood,
  DrinkRecord,
  TimeOfDay,
  UserProfile,
} from "../types";
import { localDateKey } from "../utils/date";

export type DayBucket = {
  key: string;
  date: Date;
  records: DrinkRecord[];
  total: number;
  goal: number;
};

export function getDailyGoal(profile: UserProfile): number {
  const goalMl =
    profile.goalMode === "custom" && profile.customGoalMl
      ? profile.customGoalMl
      : (profile.heightCm + profile.weightKg) * 10;

  // A goal that rounds to 0 would make every new record invalid.
  return Math.max(1, Math.round(goalMl));
}

// The first record of a day locks that day's goal, so changing the goal later
// only affects days that have no records yet.
export function getDayGoal(
  dayRecords: readonly DrinkRecord[],
  profile: UserProfile,
): number {
  let first: DrinkRecord | undefined;
  for (const record of dayRecords) {
    if (!first || new Date(record.consumedAt) < new Date(first.consumedAt)) {
      first = record;
    }
  }
  return first?.goalMlAtTime ?? getDailyGoal(profile);
}

export function getTimeOfDay(date: Date): TimeOfDay {
  const hour = date.getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

export function getCatMood(percentage: number, justDrank = false): CatMood {
  if (justDrank) return "drinking";
  if (percentage >= 100) return "celebrating";
  if (percentage >= 50) return "happy";
  if (percentage > 0) return "sipping";
  return "thirsty";
}

export function buildSevenDayBuckets(
  state: AppState,
  reference: Date,
): DayBucket[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(reference);
    date.setHours(12, 0, 0, 0);
    date.setDate(reference.getDate() - (6 - index));
    const key = localDateKey(date);
    const records = state.records
      .filter((record) => localDateKey(new Date(record.consumedAt)) === key)
      .sort(
        (first, second) =>
          new Date(second.consumedAt).getTime() -
          new Date(first.consumedAt).getTime(),
      );

    return {
      key,
      date,
      records,
      total: records.reduce((sum, record) => sum + record.amountMl, 0),
      goal: getDayGoal(records, state.profile!),
    };
  });
}
