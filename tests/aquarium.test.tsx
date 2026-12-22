import "fake-indexeddb/auto";
import { existsSync } from "node:fs";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import {
  AQUARIUM_COMPANIONS,
  AQUARIUM_ZONES,
  computeAquariumStats,
  defaultAquariumState,
  MAX_EQUIPPED_COMPANIONS,
} from "../src/aquarium";
import {
  appReducer,
  defaultReminderSettings,
  initialState,
} from "../src/appState";
import { CAT_MOOD_IMAGE, SCENE_IMAGE } from "../src/components/BrandIllustrations";
import { clearAppState, loadAppState, saveAppState } from "../src/indexedDb";
import type { AppState, DrinkRecord } from "../src/types";

vi.mock("../src/supabaseClient", () => ({
  cloudConfiguration: {
    supabaseUrl: "",
    supabasePublishableKey: "",
    vapidPublicKey: "",
    turnstileSiteKey: "",
  },
  getSupabaseClient: () => null,
  isCloudConfigured: false,
}));

const ALL_COMPANION_NAMES_ZH = [
  "小丑魚貓",
  "海龜貓",
  "章魚貓",
  "虎鯨貓",
  "海獺貓",
  "海豹貓",
  "企鵝貓",
  "魟魚貓",
  "海豚貓",
  "獨角鯨貓",
  "極光藍鯨貓",
] as const;

function dateKeyOffset(base: Date, deltaDays: number): string {
  const date = new Date(base);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + deltaDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function makeOnboardedState(overrides?: Partial<AppState>): AppState {
  return {
    ...initialState,
    isOnboarded: true,
    profile: {
      heightCm: 170,
      weightKg: 65,
      goalMode: "custom",
      customGoalMl: 1000,
    },
    containers: [{ id: "big", name: "大水壺", volumeMl: 1000 }],
    records: [],
    language: "zh-TW",
    reminderSettings: defaultReminderSettings,
    aquarium: defaultAquariumState,
    ...overrides,
  };
}

function makeRecord(
  id: string,
  amountMl: number,
  consumedAt = new Date().toISOString(),
  goalMlAtTime = 1000,
): DrinkRecord {
  return {
    id,
    amountMl,
    consumedAt,
    containerId: "big",
    containerName: "大水壺",
    isDemo: false,
    goalMlAtTime,
  };
}

function collectAllTextAndAria(container: HTMLElement): string {
  const chunks: string[] = [container.textContent ?? ""];
  container.querySelectorAll("[aria-label], [alt], [title]").forEach((el) => {
    const aria = el.getAttribute("aria-label");
    const alt = el.getAttribute("alt");
    const title = el.getAttribute("title");
    if (aria) chunks.push(aria);
    if (alt) chunks.push(alt);
    if (title) chunks.push(title);
  });
  return chunks.join(" ");
}

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await new Promise((resolve) => setTimeout(resolve, 25));
  await clearAppState();
});

describe("Aquarium domain rules (達標解鎖、一天最多一隻、防刷水)", () => {
  it("未達標（99% 目標）時不可解鎖任何角色，但有記水仍計入連勝", () => {
    const base = makeOnboardedState();
    const after = appReducer(base, {
      type: "addRecord",
      record: makeRecord("r1", 990),
    });
    const stats = computeAquariumStats(after.aquarium);

    expect(stats.completedDays).toBe(0);
    expect(stats.todayCompleted).toBe(false);
    expect(stats.unlockedCompanions).toHaveLength(0);
    expect(after.aquarium.equippedCompanionIds).toEqual([]);
    expect(stats.currentStreak).toBe(1);
    expect(stats.bestStreak).toBe(1);
  });

  it("同一天喝滿 100% 甚至 300% 目標，仍最多只算 1 個達標日且只解鎖 1 隻角色", () => {
    let state = makeOnboardedState();
    state = appReducer(state, {
      type: "addRecord",
      record: makeRecord("r1", 1000),
    });
    state = appReducer(state, {
      type: "addRecord",
      record: makeRecord("r2", 2000),
    });

    const stats = computeAquariumStats(state.aquarium);
    expect(stats.completedDays).toBe(1);
    expect(stats.unlockedCompanions.map((c) => c.id)).toEqual([
      "clownfish_cat",
    ]);
    expect(state.aquarium.equippedCompanionIds).toEqual(["clownfish_cat"]);
  });

  it("復原或刪除紀錄退回未達標時，解鎖狀態乾淨回退，重複新增刪除無法刷天數", () => {
    let state = makeOnboardedState();
    for (let i = 0; i < 3; i += 1) {
      state = appReducer(state, {
        type: "addRecord",
        record: makeRecord(`r-${i}`, 1000),
      });
      expect(computeAquariumStats(state.aquarium).completedDays).toBe(1);

      state = appReducer(state, {
        type: "deleteRecord",
        id: `r-${i}`,
      });
      const reverted = computeAquariumStats(state.aquarium);
      expect(reverted.completedDays).toBe(0);
      expect(reverted.unlockedCompanions).toHaveLength(0);
      expect(state.aquarium.equippedCompanionIds).toEqual([]);
    }
  });

  it("依 30 個累計達標日門檻（不要求連續）解鎖全部 11 隻角色與 4 種海底背景", () => {
    expect(AQUARIUM_COMPANIONS.map((c) => c.requiredDays)).toEqual([
      1, 3, 5, 7, 10, 12, 15, 18, 21, 25, 30,
    ]);
    expect(AQUARIUM_ZONES.map((z) => z.requiredCompanions)).toEqual([
      0, 3, 6, 9,
    ]);

    const now = new Date(2026, 11, 20, 12, 0, 0);
    const progress: Record<string, { totalMl: number; goalMl: number }> = {};

    // 刻意隔天達標（不連續），總計 30 天達標
    for (let day = 0; day < 30; day += 1) {
      progress[dateKeyOffset(now, -day * 2)] = {
        totalMl: 1200,
        goalMl: 1000,
      };
    }
    const stats30 = computeAquariumStats(
      { ...defaultAquariumState, dailyProgress: progress },
      now,
    );
    expect(stats30.completedDays).toBe(30);
    expect(stats30.unlockedCompanions).toHaveLength(11);
    expect(stats30.unlockedZones).toHaveLength(4);
    expect(stats30.nextCompanion).toBeNull();
    expect(stats30.currentStreak).toBe(1);
    expect(stats30.bestStreak).toBe(1);
  });

  it("連續記水天數只要當日有飲水紀錄即可累計（不需達標），且可突破 7 天上限", () => {
    const now = new Date(2026, 11, 20, 12, 0, 0);
    const progress: Record<string, { totalMl: number; goalMl: number }> = {};
    for (let i = 0; i < 10; i += 1) {
      // 偶數天只喝 250 mL（未達標）、奇數天喝滿 1000 mL（達標）
      progress[dateKeyOffset(now, -i)] = {
        totalMl: i % 2 === 0 ? 250 : 1000,
        goalMl: 1000,
      };
    }

    const stats = computeAquariumStats(
      { ...defaultAquariumState, dailyProgress: progress },
      now,
    );
    expect(stats.currentStreak).toBe(10);
    expect(stats.bestStreak).toBe(10);
    // 解鎖角色仍只計算達標天數（5 天達標 → 解鎖前 3 隻：1、3、5 天）
    expect(stats.completedDays).toBe(5);
    expect(stats.unlockedCompanions).toHaveLength(3);
  });

  it("水族箱最多同時展示 6 隻夥伴，手動收起的夥伴不會在下次記水時被自動裝回", () => {
    const now = new Date();
    const progress: Record<string, { totalMl: number; goalMl: number }> = {};
    for (let i = 1; i <= 12; i += 1) {
      progress[dateKeyOffset(now, -i)] = { totalMl: 1000, goalMl: 1000 };
    }

    let state = makeOnboardedState({
      aquarium: {
        ...defaultAquariumState,
        dailyProgress: progress,
        equippedCompanionIds: [
          "clownfish_cat",
          "turtle_cat",
          "octopus_cat",
          "orca_cat",
          "otter_cat",
          "seal_cat",
        ],
      },
    });
    expect(MAX_EQUIPPED_COMPANIONS).toBe(6);
    expect(computeAquariumStats(state.aquarium, now).unlockedCompanions).toHaveLength(6);

    // 補滿到第 15 天解鎖第 7 隻（penguin_cat）
    state = {
      ...state,
      aquarium: {
        ...state.aquarium,
        dailyProgress: {
          ...state.aquarium.dailyProgress,
          [dateKeyOffset(now, -13)]: { totalMl: 1000, goalMl: 1000 },
          [dateKeyOffset(now, -14)]: { totalMl: 1000, goalMl: 1000 },
          [dateKeyOffset(now, -15)]: { totalMl: 1000, goalMl: 1000 },
        },
      },
    };
    expect(computeAquariumStats(state.aquarium, now).unlockedCompanions).toHaveLength(7);

    // 滿 6 隻時再點第 7 隻不可裝入
    state = appReducer(state, {
      type: "toggleAquariumCompanion",
      companionId: "penguin_cat",
    });
    expect(state.aquarium.equippedCompanionIds).toHaveLength(6);
    expect(state.aquarium.equippedCompanionIds).not.toContain("penguin_cat");

    // 先收起一隻（例如 clownfish_cat），再裝入 penguin_cat
    state = appReducer(state, {
      type: "toggleAquariumCompanion",
      companionId: "clownfish_cat",
    });
    expect(state.aquarium.dismissedCompanionIds).toContain("clownfish_cat");
    state = appReducer(state, {
      type: "toggleAquariumCompanion",
      companionId: "penguin_cat",
    });
    expect(state.aquarium.equippedCompanionIds).toContain("penguin_cat");
    expect(state.aquarium.equippedCompanionIds).not.toContain("clownfish_cat");

    // 再收起一隻讓槽位變 5 格，記水也不會自動把手動收起的 clownfish_cat / penguin_cat 塞回
    state = appReducer(state, {
      type: "toggleAquariumCompanion",
      companionId: "penguin_cat",
    });
    state = appReducer(state, {
      type: "addRecord",
      record: makeRecord("today-sip", 200),
    });
    expect(state.aquarium.equippedCompanionIds).not.toContain("clownfish_cat");
    expect(state.aquarium.equippedCompanionIds).not.toContain("penguin_cat");
  });
});

describe("水族箱設定與圖片", () => {
  it("達標天數暫時減少再恢復後，保留選過的海域與收起的夥伴", () => {
    const now = new Date();
    const progress: Record<string, { totalMl: number; goalMl: number }> = {};
    for (let i = 1; i <= 4; i += 1) {
      progress[dateKeyOffset(now, -i)] = { totalMl: 1000, goalMl: 1000 };
    }
    const today = makeRecord("today", 1000);
    let state = makeOnboardedState({
      aquarium: { ...defaultAquariumState, dailyProgress: progress },
    });
    state = appReducer(state, { type: "addRecord", record: today });
    state = appReducer(state, {
      type: "selectAquariumZone",
      zoneId: "pastel_coral",
    });
    state = appReducer(state, {
      type: "toggleAquariumCompanion",
      companionId: "octopus_cat",
    });
    const before = state.aquarium;

    state = appReducer(state, {
      type: "updateRecord",
      record: { ...today, amountMl: 200 },
    });
    // 海域暫時鎖住時，畫面退回陽光淺灘。
    expect(computeAquariumStats(state.aquarium, now).activeZone).toBe(
      "sunlit_shallows",
    );

    state = appReducer(state, { type: "updateRecord", record: today });
    expect(state.aquarium).toEqual(before);
    expect(computeAquariumStats(state.aquarium, now).activeZone).toBe(
      "pastel_coral",
    );
  });

  it("程式引用的插畫都存在於 public/", () => {
    const paths = [
      ...AQUARIUM_COMPANIONS.map((companion) => companion.image),
      ...AQUARIUM_ZONES.flatMap((zone) => zone.backdropImage ?? []),
      ...Object.values(CAT_MOOD_IMAGE),
      ...Object.values(SCENE_IMAGE),
    ];
    expect(paths.filter((path) => !existsSync(`public/${path}`))).toEqual([]);
  });
});

describe("Aquarium UI & strict silhouette secrecy (黑影保密與互動流程)", () => {
  it("未解鎖狀態進入水族箱頁：完全隱藏全部 11 隻角色真實名稱，只顯示純黑剪影與 ？？？", async () => {
    await saveAppState(makeOnboardedState());
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "今天也好好喝水" });

    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    fireEvent.click(within(nav).getByRole("button", { name: /水族箱/ }));
    await screen.findByRole("heading", { name: "陽光淺灘" });

    const leakedText = collectAllTextAndAria(container);
    for (const name of ALL_COMPANION_NAMES_ZH) {
      expect(leakedText).not.toContain(name);
    }

    const silhouettes = container.querySelectorAll(".companion-silhouette-img");
    // 11 張圖鑑卡片剪影 + 1 張進度卡下一隻剪影
    expect(silhouettes.length).toBe(12);
    expect(screen.getAllByText("？？？").length).toBe(11);
  });

  it("今日頁記水達標 → 顯示解鎖慶祝橫幅與導覽列提示點 → 進入水族箱清除提示點 → 仍隱藏其餘 10 隻名稱", async () => {
    await saveAppState(makeOnboardedState());
    const { container } = render(<App />);
    await screen.findByRole("heading", { name: "今天也好好喝水" });

    fireEvent.click(
      screen.getByRole("button", { name: /大水壺 1000 mL，記錄喝水/ }),
    );

    // 慶祝橫幅出現，且導覽列亮起提示圓點
    const unlockBanner = await screen.findByRole("button", {
      name: /小丑魚貓/,
    });
    expect(unlockBanner).toBeTruthy();

    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    const aquariumBtn = within(nav).getByRole("button", { name: /水族箱/ });
    expect(aquariumBtn.querySelector(".nav-dot")).not.toBeNull();

    // 點擊橫幅進入水族箱，提示圓點自動消失
    fireEvent.click(unlockBanner);
    await screen.findByRole("heading", { name: "陽光淺灘" });
    await waitFor(() => {
      expect(aquariumBtn.querySelector(".nav-dot")).toBeNull();
    });

    // 僅第 1 隻解鎖並顯示名稱，其餘 10 隻（含下一隻海龜貓）仍完全隱藏
    expect(screen.getByText("小丑魚貓")).toBeTruthy();
    const textAndAria = collectAllTextAndAria(container);
    for (const lockedName of ALL_COMPANION_NAMES_ZH.slice(1)) {
      expect(textAndAria).not.toContain(lockedName);
    }

    // 點擊水族箱內的小丑魚貓與鯊魚貓顯示互動台詞
    fireEvent.click(screen.getByRole("button", { name: /點點小丑魚貓/ }));
    expect(screen.getByRole("status")).toBeTruthy();
  });

  it("解鎖第 3 隻後可切換至粉彩珊瑚礁並保存；未解鎖海域維持 disabled", async () => {
    const now = new Date();
    const progress: Record<string, { totalMl: number; goalMl: number }> = {};
    for (let i = 1; i <= 5; i += 1) {
      progress[dateKeyOffset(now, -i)] = { totalMl: 1000, goalMl: 1000 };
    }
    await saveAppState(
      makeOnboardedState({
        aquarium: {
          ...defaultAquariumState,
          dailyProgress: progress,
          equippedCompanionIds: [
            "clownfish_cat",
            "turtle_cat",
            "octopus_cat",
          ],
          lastSeenUnlockedCount: 3,
        },
      }),
    );

    render(<App />);
    await screen.findByRole("heading", { name: "今天也好好喝水" });

    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    fireEvent.click(within(nav).getByRole("button", { name: /水族箱/ }));

    const coralButton = await screen.findByRole("button", { name: /粉彩珊瑚礁/ });
    const kelpButton = screen.getByRole("button", { name: /翡翠海帶林/ });
    expect((kelpButton as HTMLButtonElement).disabled).toBe(true);
    expect((coralButton as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(coralButton);
    await screen.findByRole("heading", { name: "粉彩珊瑚礁" });
    await waitFor(async () => {
      expect((await loadAppState())?.aquarium.activeZone).toBe("pastel_coral");
    });
  });
});
