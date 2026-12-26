export type GoalMode = "formula" | "custom";

export type AppLanguage = "en" | "zh-TW" | "th";

export type UserProfile = {
  heightCm: number;
  weightKg: number;
  goalMode: GoalMode;
  customGoalMl: number | null;
};

export type Container = {
  id: string;
  name: string;
  volumeMl: number;
};

export type DrinkRecord = {
  id: string;
  amountMl: number;
  consumedAt: string;
  containerId: string | null;
  containerName: string;
  isDemo: boolean;
  goalMlAtTime: number;
};

export type ReminderIntervalMinutes = 30 | 60 | 90;

export type ReminderSettings = {
  enabled: boolean;
  startTime: string;
  endTime: string;
  intervalMinutes: ReminderIntervalMinutes;
};

export type AquariumZoneId =
  | "sunlit_shallows"
  | "pastel_coral"
  | "emerald_kelp"
  | "aurora_abyss";

export type DailyAquariumLog = {
  totalMl: number;
  goalMl: number;
};

export type AquariumState = {
  dailyProgress: Record<string, DailyAquariumLog>;
  activeZone: AquariumZoneId;
  equippedCompanionIds: string[];
  dismissedCompanionIds: string[];
  lastSeenUnlockedCount: number;
};

export type AppState = {
  isOnboarded: boolean;
  profile: UserProfile | null;
  containers: Container[];
  records: DrinkRecord[];
  language: AppLanguage;
  reminderSettings: ReminderSettings;
  aquarium: AquariumState;
};

export type AppAction =
  | {
      type: "completeSetup";
      profile: UserProfile;
      container: Container;
    }
  | { type: "addRecord"; record: DrinkRecord }
  | { type: "updateRecord"; record: DrinkRecord }
  | { type: "deleteRecord"; id: string }
  | { type: "updateProfile"; profile: UserProfile }
  | { type: "addContainer"; container: Container }
  | { type: "updateContainer"; container: Container }
  | { type: "deleteContainer"; id: string }
  | { type: "setLanguage"; language: AppLanguage }
  | { type: "updateReminderSettings"; settings: ReminderSettings }
  | { type: "selectAquariumZone"; zoneId: AquariumZoneId }
  | { type: "toggleAquariumCompanion"; companionId: string }
  | { type: "markAquariumSeen" }
  | { type: "hydrate"; state: AppState }
  | { type: "reset" };

export type AppView = "today" | "aquarium" | "history" | "settings";

export type CatMood =
  | "thirsty"
  | "sipping"
  | "happy"
  | "drinking"
  | "celebrating";

export type TimeOfDay = "morning" | "afternoon" | "evening";
