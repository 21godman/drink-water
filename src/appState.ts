import {
  computeAquariumStats,
  defaultAquariumState,
  MAX_EQUIPPED_COMPANIONS,
  syncAquariumForDates,
} from "./aquarium";
import { getDailyGoal, getDayGoal } from "./domain/hydration";
import type { AppAction, AppState, ReminderSettings } from "./types";
import {
  getRetentionBounds,
  isSameLocalDay,
  localDateKey,
  toDateTimeLocal,
} from "./utils/date";

export {
  getDailyGoal,
  getDayGoal,
  getRetentionBounds,
  isSameLocalDay,
  localDateKey,
  toDateTimeLocal,
};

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
