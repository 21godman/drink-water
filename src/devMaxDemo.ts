import { localDateKey } from "./appState";
import type { AppState, DailyAquariumLog, DrinkRecord } from "./types";

export function isDevMaxDemo(): boolean {
  return (
    Boolean(import.meta.env.DEV) &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("demo") === "max"
  );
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
        "clownfish_cat",
        "turtle_cat",
        "octopus_cat",
        "narwhal_cat",
        "aurora_whale_cat",
        "dolphin_cat",
      ],
      dismissedCompanionIds: [],
      lastSeenUnlockedCount: 11,
    },
  };
}
