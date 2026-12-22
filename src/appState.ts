import {
  computeAquariumStats,
  defaultAquariumState,
  MAX_EQUIPPED_COMPANIONS,
  syncAquariumForDates,
} from "./aquarium";
import type {
  AppAction,
  AppState,
  DrinkRecord,
  ReminderSettings,
  UserProfile,
} from "./types";

export const defaultReminderSettings: ReminderSettings = {
  enabled: false,
  startTime: "07:00",
  endTime: "23:00",
  intervalMinutes: 60,
};

export const initialState: AppState = {
  isOnboarded: false,
  profile: null,
  containers: [],
  records: [],
  language: "zh-TW",
  reminderSettings: defaultReminderSettings,
  aquarium: defaultAquariumState,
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

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getRetentionBounds(reference = new Date()): {
  earliest: Date;
  latest: Date;
} {
  const earliest = new Date(reference);
  earliest.setHours(0, 0, 0, 0);
  earliest.setDate(earliest.getDate() - 6);

  return { earliest, latest: new Date(reference) };
}

export function isSameLocalDay(isoDate: string, reference: Date): boolean {
  return localDateKey(new Date(isoDate)) === localDateKey(reference);
}

export function toDateTimeLocal(isoDate: string): string {
  const date = new Date(isoDate);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "completeSetup":
      if (state.isOnboarded) return state;
      return {
        ...state,
        isOnboarded: true,
        profile: action.profile,
        containers: [action.container],
      };
    case "addRecord": {
      if (state.records.some((record) => record.id === action.record.id)) return state;
      const records = [...state.records, action.record];
      const dateKey = localDateKey(new Date(action.record.consumedAt));
      return {
        ...state,
        records,
        aquarium: syncAquariumForDates(
          state.aquarium,
          records,
          state.profile,
          [dateKey],
        ),
      };
    }
    case "updateRecord": {
      const existing = state.records.find(
        (record) => record.id === action.record.id,
      );
      if (!existing) return state;
      const records = state.records.map((record) =>
        record.id === action.record.id ? action.record : record,
      );
      const affectedKeys = [
        localDateKey(new Date(existing.consumedAt)),
        localDateKey(new Date(action.record.consumedAt)),
      ];
      return {
        ...state,
        records,
        aquarium: syncAquariumForDates(
          state.aquarium,
          records,
          state.profile,
          affectedKeys,
        ),
      };
    }
    case "deleteRecord": {
      const existing = state.records.find((record) => record.id === action.id);
      if (!existing) return state;
      const records = state.records.filter((record) => record.id !== action.id);
      const dateKey = localDateKey(new Date(existing.consumedAt));
      return {
        ...state,
        records,
        aquarium: syncAquariumForDates(
          state.aquarium,
          records,
          state.profile,
          [dateKey],
        ),
      };
    }
    case "updateProfile":
      return { ...state, profile: action.profile };
    case "addContainer":
      if (state.containers.some((container) => container.id === action.container.id)) return state;
      return { ...state, containers: [...state.containers, action.container] };
    case "updateContainer":
      return {
        ...state,
        containers: state.containers.map((container) =>
          container.id === action.container.id ? action.container : container,
        ),
      };
    case "deleteContainer":
      if (state.containers.length === 1) return state;
      return {
        ...state,
        containers: state.containers.filter(
          (container) => container.id !== action.id,
        ),
      };
    case "setLanguage":
      return { ...state, language: action.language };
    case "updateReminderSettings":
      return { ...state, reminderSettings: action.settings };
    case "selectAquariumZone": {
      const stats = computeAquariumStats(state.aquarium);
      if (!stats.unlockedZoneIds.has(action.zoneId)) return state;
      return {
        ...state,
        aquarium: { ...state.aquarium, activeZone: action.zoneId },
      };
    }
    case "toggleAquariumCompanion": {
      const stats = computeAquariumStats(state.aquarium);
      if (!stats.unlockedCompanionIds.has(action.companionId)) return state;
      const equipped = state.aquarium.equippedCompanionIds;
      const dismissed = state.aquarium.dismissedCompanionIds;
      if (equipped.includes(action.companionId)) {
        return {
          ...state,
          aquarium: {
            ...state.aquarium,
            equippedCompanionIds: equipped.filter(
              (id) => id !== action.companionId,
            ),
            dismissedCompanionIds: dismissed.includes(action.companionId)
              ? dismissed
              : [...dismissed, action.companionId],
          },
        };
      }
      if (equipped.length >= MAX_EQUIPPED_COMPANIONS) return state;
      return {
        ...state,
        aquarium: {
          ...state.aquarium,
          equippedCompanionIds: [...equipped, action.companionId],
          dismissedCompanionIds: dismissed.filter(
            (id) => id !== action.companionId,
          ),
        },
      };
    }
    case "markAquariumSeen": {
      const stats = computeAquariumStats(state.aquarium);
      if (
        state.aquarium.lastSeenUnlockedCount === stats.unlockedCompanions.length
      ) {
        return state;
      }
      return {
        ...state,
        aquarium: {
          ...state.aquarium,
          lastSeenUnlockedCount: stats.unlockedCompanions.length,
        },
      };
    }
    case "hydrate":
      return action.state;
    case "reset":
      return initialState;
    default:
      return state;
  }
}
