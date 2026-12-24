import { localDateKey } from "./appState";
import type { CloudReminders } from "./cloudTypes";
import type { AppState, DailyAquariumLog, DrinkRecord } from "./types";

export function isDevMaxDemo(): boolean {
  return (
    Boolean(import.meta.env.DEV) &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("demo") === "max"
  );
}

/** 展示模式專用的假雲端物件，避免動到這個瀏覽器真正的雲端身分。 */
export function createDemoCloudReminders(): CloudReminders {
  const noop = async () => undefined;
  return {
    configured: false,
    loading: false,
    busy: false,
    membershipRole: null,
    notificationPermission: "unsupported",
    subscriptionActive: false,
    serverSettings: null,
    nextReminderAt: null,
    cloudCleanupPending: false,
    generatedInvite: null,
    error: null,
    redeemInvite: noop,
    createInvite: async () => ({ code: "DEMO", expiresAt: "" }),
    clearGeneratedInvite: () => undefined,
    listMembers: async () => [],
    removeMember: noop,
    enableReminders: noop,
    disableReminders: noop,
    saveReminderSettings: noop,
    testReminder: noop,
    prepareCloudIdentityRemoval: () => false,
    cancelCloudIdentityRemoval: () => undefined,
    removeCloudIdentity: noop,
    clearError: () => undefined,
  };
}

export function createMaxAquariumDemoState(now = new Date()): AppState {
  const dailyProgress: Record<string, DailyAquariumLog> = {};
  for (let i = 0; i < 30; i += 1) {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(now.getDate() - i);
    dailyProgress[localDateKey(date)] = { totalMl: 2000, goalMl: 2000 };
  }

  const recentRecords: DrinkRecord[] = [];
  for (let i = 0; i < 7; i += 1) {
    const morning = new Date(now);
    morning.setDate(now.getDate() - i);
    morning.setHours(9, 30, 0, 0);
    const afternoon = new Date(now);
    afternoon.setDate(now.getDate() - i);
    afternoon.setHours(15, 0, 0, 0);

    recentRecords.push(
      {
        id: `demo-m-${i}`,
        amountMl: 1000,
        consumedAt: morning.toISOString(),
        containerId: "demo-bottle",
        containerName: "大水壺",
        isDemo: false,
        goalMlAtTime: 2000,
      },
      {
        id: `demo-a-${i}`,
        amountMl: 1000,
        consumedAt: afternoon.toISOString(),
        containerId: "demo-bottle",
        containerName: "大水壺",
        isDemo: false,
        goalMlAtTime: 2000,
      },
    );
  }

  return {
    isOnboarded: true,
    profile: {
      heightCm: 170,
      weightKg: 65,
      goalMode: "custom",
      customGoalMl: 2000,
    },
    containers: [
      { id: "demo-bottle", name: "大水壺", volumeMl: 1000 },
      { id: "demo-mug", name: "馬克杯", volumeMl: 300 },
    ],
    records: recentRecords,
    language: "zh-TW",
    reminderSettings: {
      enabled: false,
      startTime: "08:00",
      endTime: "22:00",
      intervalMinutes: 60,
    },
    aquarium: {
      dailyProgress,
      activeZone: "aurora_abyss",
      equippedCompanionIds: [
        "gray_shark_cat",
        "clownfish_cat",
        "turtle_cat",
        "octopus_cat",
        "narwhal_cat",
        "aurora_whale_cat",
      ],
      dismissedCompanionIds: [],
      lastSeenUnlockedCount: 12,
    },
  };
}
