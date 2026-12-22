import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import {
  clearAppState,
  commitAppActions,
  isAppState,
  loadAppSnapshot,
  loadAppState,
  openDatabase,
  pruneExpiredRecords,
  saveAppState,
} from "../src/indexedDb";
import { defaultAquariumState } from "../src/aquarium";
import { defaultReminderSettings } from "../src/appState";
import type { AppState, DrinkRecord } from "../src/types";

const savedState: AppState = {
  isOnboarded: true,
  profile: {
    heightCm: 170,
    weightKg: 65,
    goalMode: "formula",
    customGoalMl: null,
  },
  containers: [{ id: "bottle", name: "水壺", volumeMl: 600 }],
  records: [],
  language: "zh-TW",
  reminderSettings: defaultReminderSettings,
  aquarium: defaultAquariumState,
};

function record(id: string, consumedAt: string): DrinkRecord {
  return {
    id,
    amountMl: 600,
    consumedAt,
    containerId: "bottle",
    containerName: "水壺",
    isDemo: false,
    goalMlAtTime: 2350,
  };
}

afterEach(clearAppState);

describe("IndexedDB persistence", () => {
  it("可讀取已升級至版本 2 的資料庫", async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("drink-water", 2);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("app-state")) {
          request.result.createObjectStore("app-state", { keyPath: "key" });
        }
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });

    await saveAppState(savedState);
    expect(await loadAppState()).toEqual(savedState);
  });

  it("保存、讀取與清除完整 AppState", async () => {
    await saveAppState(savedState);
    expect(await loadAppState()).toEqual(savedState);

    await clearAppState();
    expect(await loadAppState()).toBeNull();
  });

  it("拒絕載入格式不正確的資料", async () => {
    const database = await openDatabase();
    const transaction = database.transaction("app-state", "readwrite");
    transaction.objectStore("app-state").put({
      key: "current",
      value: { isOnboarded: "yes" },
    });
    await new Promise<void>((resolve) => {
      transaction.oncomplete = () => resolve();
    });
    database.close();

    await expect(loadAppState()).rejects.toThrow("本機資料格式不正確");
  });

  it("載入時只移除 0 mL 的壞紀錄，其他資料照常保留", async () => {
    const now = Date.now();
    const good = record("good", new Date(now - 2000).toISOString());
    const bad = {
      ...record("bad", new Date(now - 1000).toISOString()),
      amountMl: 0,
    };
    await saveAppState({ ...savedState, records: [good, bad] });

    const loaded = await loadAppSnapshot();
    expect(loaded.state).toEqual({ ...savedState, records: [good] });

    // 清理結果已寫回，再次載入不需要重新修復。
    expect((await loadAppSnapshot()).revision).toBe(loaded.revision);
  });

  it("寫入時忽略 0 mL 的新增與修改，不影響既有紀錄", async () => {
    const good = record("good", new Date(Date.now() - 1000).toISOString());
    await saveAppState({ ...savedState, records: [good] });
    const { resetId } = await loadAppSnapshot();

    const committed = await commitAppActions(
      [
        { type: "addRecord", record: { ...good, id: "bad", amountMl: 0 } },
        { type: "updateRecord", record: { ...good, amountMl: 0 } },
      ],
      resetId,
    );

    expect(committed.state?.records).toEqual([good]);
    expect((await loadAppState())?.records).toEqual([good]);
  });

  it("驗證 AppState 必須包含有效 profile 與容器", () => {
    expect(isAppState(savedState)).toBe(true);
    expect(isAppState({ ...savedState, containers: [] })).toBe(false);
  });

  it("載入舊格式時補上預設提醒設定且保留原資料", async () => {
    const legacyState: Record<string, unknown> = { ...savedState };
    delete legacyState.reminderSettings;
    const database = await openDatabase();
    const transaction = database.transaction("app-state", "readwrite");
    transaction.objectStore("app-state").put({
      key: "current",
      value: legacyState,
    });
    await new Promise<void>((resolve) => {
      transaction.oncomplete = () => resolve();
    });
    database.close();

    expect(await loadAppState()).toEqual(savedState);
  });

  it("載入舊格式時補上繁體中文並移除示範紀錄", async () => {
    const legacyState: Record<string, unknown> = {
      ...savedState,
      demoEnabled: true,
      records: [
        {
          ...record("demo", new Date().toISOString()),
          isDemo: true,
        },
      ],
    };
    delete legacyState.language;
    const database = await openDatabase();
    const transaction = database.transaction("app-state", "readwrite");
    transaction.objectStore("app-state").put({
      key: "current",
      value: legacyState,
    });
    await new Promise<void>((resolve) => {
      transaction.oncomplete = () => resolve();
    });
    database.close();

    expect(await loadAppState()).toEqual(savedState);
  });

  it("拒絕無效的提醒設定格式", () => {
    expect(
      isAppState({
        ...savedState,
        reminderSettings: {
          enabled: true,
          startTime: "7am",
          endTime: "23:00",
          intervalMinutes: 45,
        },
      }),
    ).toBe(false);
  });

  it("載入缺少 aquarium 的舊版 v2 快照時，自動回溯計算 7 天內達標紀錄與初始夥伴（2 天僅解鎖 1 隻，3 天解鎖 2 隻）", async () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const twoDaysAgo = new Date(today);
    twoDaysAgo.setDate(today.getDate() - 2);
    const threeDaysAgo = new Date(today);
    threeDaysAgo.setDate(today.getDate() - 3);

    const twoDayLegacy: Record<string, unknown> = {
      ...savedState,
      records: [
        { ...record("r2", yesterday.toISOString()), amountMl: 2400 },
        { ...record("r3", twoDaysAgo.toISOString()), amountMl: 2350 },
      ],
    };
    delete twoDayLegacy.aquarium;

    const database = await openDatabase();
    const tx1 = database.transaction("app-state", "readwrite");
    tx1.objectStore("app-state").put({ key: "current", value: twoDayLegacy });
    await new Promise<void>((resolve) => {
      tx1.oncomplete = () => resolve();
    });
    const loadedTwo = await loadAppState();
    expect(loadedTwo?.aquarium.equippedCompanionIds).toEqual(["clownfish_cat"]);

    const legacyState: Record<string, unknown> = {
      ...savedState,
      records: [
        // 今天未達標 (1000 / 2350)
        { ...record("r1", today.toISOString()), amountMl: 1000 },
        // 前三天達標
        { ...record("r2", yesterday.toISOString()), amountMl: 2400 },
        { ...record("r3", twoDaysAgo.toISOString()), amountMl: 2350 },
        { ...record("r4", threeDaysAgo.toISOString()), amountMl: 2500 },
      ],
    };
    delete legacyState.aquarium;

    const transaction = database.transaction("app-state", "readwrite");
    transaction.objectStore("app-state").put({
      key: "current",
      value: legacyState,
    });
    await new Promise<void>((resolve) => {
      transaction.oncomplete = () => resolve();
    });
    database.close();

    const loaded = await loadAppState();
    expect(loaded).not.toBeNull();
    expect(loaded?.aquarium.equippedCompanionIds).toEqual([
      "clownfish_cat",
      "turtle_cat",
    ]);
    expect(loaded?.aquarium.lastSeenUnlockedCount).toBe(0);
    expect(Object.keys(loaded?.aquarium.dailyProgress ?? {})).toHaveLength(4);
  });

  it("拒絕格式不合法的 aquarium 狀態（非法海域、超過 6 隻裝備、無效日期 key）", () => {
    expect(
      isAppState({
        ...savedState,
        aquarium: {
          ...defaultAquariumState,
          activeZone: "invalid_zone",
        },
      }),
    ).toBe(false);

    expect(
      isAppState({
        ...savedState,
        aquarium: {
          ...defaultAquariumState,
          equippedCompanionIds: [
            "clownfish_cat",
            "turtle_cat",
            "octopus_cat",
            "orca_cat",
            "otter_cat",
            "seal_cat",
            "penguin_cat",
          ],
        },
      }),
    ).toBe(false);

    expect(
      isAppState({
        ...savedState,
        aquarium: {
          ...defaultAquariumState,
          dailyProgress: {
            "2026-99-99": { totalMl: 2000, goalMl: 2000 },
          },
        },
      }),
    ).toBe(false);
  });

  it("過期紀錄被清除後，aquarium.dailyProgress 與已解鎖角色仍永久留存", async () => {
    const expired = new Date();
    expired.setDate(expired.getDate() - 10);
    const expiredKey = `${expired.getFullYear()}-${String(expired.getMonth() + 1).padStart(2, "0")}-${String(expired.getDate()).padStart(2, "0")}`;

    await saveAppState({
      ...savedState,
      records: [record("expired", expired.toISOString())],
      aquarium: {
        ...defaultAquariumState,
        dailyProgress: {
          [expiredKey]: { totalMl: 2400, goalMl: 2350 },
        },
        equippedCompanionIds: ["clownfish_cat"],
      },
    });

    const loaded = await loadAppState();
    expect(loaded?.records).toEqual([]);
    expect(loaded?.aquarium.dailyProgress[expiredKey]).toEqual({
      totalMl: 2400,
      goalMl: 2350,
    });
    expect(loaded?.aquarium.equippedCompanionIds).toEqual(["clownfish_cat"]);
  });
});

describe("seven-day retention", () => {
  it("保留今天與前六個本地日曆日，移除更舊和未來的紀錄", () => {
    const now = new Date(2026, 6, 20, 12, 0, 0);
    const records = [
      record("today", new Date(2026, 6, 20, 11, 59).toISOString()),
      record("boundary", new Date(2026, 6, 14, 0, 0).toISOString()),
      record("expired", new Date(2026, 6, 13, 23, 59).toISOString()),
      record("future", new Date(2026, 6, 20, 12, 1).toISOString()),
    ];

    expect(pruneExpiredRecords(records, now).map(({ id }) => id)).toEqual([
      "today",
      "boundary",
    ]);
  });

  it("正確處理跨月份與跨年份邊界", () => {
    const now = new Date(2027, 0, 3, 9, 0, 0);
    const records = [
      record("kept", new Date(2026, 11, 28, 0, 0).toISOString()),
      record("expired", new Date(2026, 11, 27, 23, 59).toISOString()),
    ];

    expect(pruneExpiredRecords(records, now).map(({ id }) => id)).toEqual([
      "kept",
    ]);
  });

  it("儲存前自動移除過期紀錄", async () => {
    const now = new Date();
    const expired = new Date(now);
    expired.setDate(expired.getDate() - 8);

    await saveAppState({
      ...savedState,
      records: [
        record("current", new Date(now.getTime() - 1000).toISOString()),
        record("expired", expired.toISOString()),
      ],
    });

    expect((await loadAppState())?.records.map(({ id }) => id)).toEqual([
      "current",
    ]);
  });
});
