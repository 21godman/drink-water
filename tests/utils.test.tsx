import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultAquariumState } from "../src/aquarium";
import { defaultReminderSettings, initialState } from "../src/appState";
import {
  clearPendingCloudCleanup,
  hasPendingCloudCleanup,
  scheduleCloudCleanup,
} from "../src/cloudUtils";
import {
  buildSevenDayBuckets,
  getCatMood,
  getTimeOfDay,
} from "../src/domain/hydration";
import { I18nProvider } from "../src/i18n";
import TurnstileWidget from "../src/TurnstileWidget";
import {
  assetUrl,
  copyTextToClipboard,
  getDeviceTimeZone,
  getErrorMessage,
  getRetentionBounds,
  isAppLanguage,
  isFinitePositiveNumber,
  isHalfHourScheduleValid,
  isHalfHourTime,
  isIosDevice,
  isObject,
  isReminderSettingsEqual,
  isSameLocalDay,
  isValidDateKey,
  localDateKey,
  parseDateKeyLocal,
  parsePositiveNumber,
  prefersReducedMotion,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
  shiftDateKey,
  toDateTimeLocal,
} from "../src/utils";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.getElementById("cloudflare-turnstile-script")?.remove();
  delete window.turnstile;
});

describe("utils/date", () => {
  it("格式化、解析、驗證與位移本地日期鍵", () => {
    const date = new Date(2026, 6, 15, 10, 30);
    expect(localDateKey(date)).toBe("2026-07-15");
    expect(localDateKey(parseDateKeyLocal("2026-07-15"))).toBe("2026-07-15");
    expect(shiftDateKey("2026-07-15", -1)).toBe("2026-07-14");
    expect(shiftDateKey("2026-02-28", 1)).toBe("2026-03-01");

    expect(isValidDateKey("2026-07-15")).toBe(true);
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(isValidDateKey("2026/07/15")).toBe(false);
  });

  it("計算 7 天保存邊界、同日判斷與 datetime-local 格式", () => {
    const ref = new Date(2026, 6, 15, 18, 45);
    const { earliest, latest } = getRetentionBounds(ref);
    expect(localDateKey(earliest)).toBe("2026-07-09");
    expect(earliest.getHours()).toBe(0);
    expect(latest.getTime()).toBe(ref.getTime());

    expect(isSameLocalDay(ref.toISOString(), ref)).toBe(true);
    expect(toDateTimeLocal(ref.toISOString())).toBe("2026-07-15T18:45");
  });
});

describe("utils/validation", () => {
  it("驗證物件、正數、語系與半點提醒排程", () => {
    expect(isObject({})).toBe(true);
    expect(isObject(null)).toBe(false);
    expect(isFinitePositiveNumber(12.5)).toBe(true);
    expect(isFinitePositiveNumber(0)).toBe(false);
    expect(isFinitePositiveNumber(Number.NaN)).toBe(false);

    expect(parsePositiveNumber("350")).toBe(350);
    expect(parsePositiveNumber("0")).toBeNull();
    expect(parsePositiveNumber("-10")).toBeNull();
    expect(parsePositiveNumber("abc")).toBeNull();

    expect(isAppLanguage("zh-TW")).toBe(true);
    expect(isAppLanguage("en")).toBe(true);
    expect(isAppLanguage("th")).toBe(true);
    expect(isAppLanguage("ja")).toBe(false);

    expect(isHalfHourTime("07:00")).toBe(true);
    expect(isHalfHourTime("23:30")).toBe(true);
    expect(isHalfHourTime("07:15")).toBe(false);

    expect(isHalfHourScheduleValid(defaultReminderSettings)).toBe(true);
    expect(
      isHalfHourScheduleValid({
        ...defaultReminderSettings,
        startTime: "23:00",
        endTime: "07:00",
      }),
    ).toBe(false);

    expect(
      isReminderSettingsEqual(defaultReminderSettings, {
        ...defaultReminderSettings,
      }),
    ).toBe(true);
    expect(
      isReminderSettingsEqual(defaultReminderSettings, {
        ...defaultReminderSettings,
        intervalMinutes: 90,
      }),
    ).toBe(false);
  });
});

describe("utils/asset", () => {
  it("正確拼接不同 BASE_URL 格式的資源路徑", () => {
    expect(assetUrl("art/cat-happy.webp", "/")).toBe("/art/cat-happy.webp");
    expect(assetUrl("art/cat-happy.webp", "/drink-water")).toBe(
      "/drink-water/art/cat-happy.webp",
    );
    expect(assetUrl("art/cat-happy.webp", "/drink-water/")).toBe(
      "/drink-water/art/cat-happy.webp",
    );
  });
});

describe("utils/storage & cloudUtils 安全降級", () => {
  it("正常讀寫與刪除 storage，並在 storage 拋錯時安全降級不崩潰", () => {
    const key = "drink-water:test-safe-storage";
    expect(safeStorageSet(key, "ok")).toBe(true);
    expect(safeStorageGet(key)).toBe("ok");
    expect(safeStorageRemove(key)).toBe(true);
    expect(safeStorageGet(key)).toBeNull();

    const brokenStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    } as unknown as Storage;

    expect(safeStorageGet(key, brokenStorage)).toBeNull();
    expect(safeStorageSet(key, "ok", brokenStorage)).toBe(false);
    expect(safeStorageRemove(key, brokenStorage)).toBe(false);
    expect(safeStorageGet(key, null)).toBeNull();
  });

  it("localStorage 無法存取時 cloudUtils 清理旗標不拋出例外", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });

    expect(hasPendingCloudCleanup()).toBe(false);
    expect(scheduleCloudCleanup()).toBe(true);
    expect(() => clearPendingCloudCleanup()).not.toThrow();
  });
});

describe("utils/platform", () => {
  it("安全取得錯誤訊息、時區、偏好動態、iOS 偵測與剪貼簿操作", async () => {
    expect(getErrorMessage(new Error("boom"), "fallback")).toBe("boom");
    expect(getErrorMessage(new Error(""), "fallback")).toBe("fallback");
    expect(getErrorMessage("raw", "fallback")).toBe("fallback");

    expect(getDeviceTimeZone().length).toBeGreaterThan(0);
    expect(typeof isIosDevice()).toBe("boolean");
    expect(typeof prefersReducedMotion()).toBe("boolean");

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    expect(await copyTextToClipboard("ABCD")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("ABCD");

    writeText.mockRejectedValueOnce(new Error("denied"));
    expect(await copyTextToClipboard("ABCD")).toBe(false);

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    expect(await copyTextToClipboard("ABCD")).toBe(false);
  });
});

describe("domain/hydration", () => {
  it("正確判斷時段、貓咪心情與七日統計桶", () => {
    expect(getTimeOfDay(new Date(2026, 6, 15, 8, 0))).toBe("morning");
    expect(getTimeOfDay(new Date(2026, 6, 15, 14, 0))).toBe("afternoon");
    expect(getTimeOfDay(new Date(2026, 6, 15, 20, 0))).toBe("evening");

    expect(getCatMood(0, true)).toBe("drinking");
    expect(getCatMood(100)).toBe("celebrating");
    expect(getCatMood(55)).toBe("happy");
    expect(getCatMood(10)).toBe("sipping");
    expect(getCatMood(0)).toBe("thirsty");

    const reference = new Date(2026, 6, 15, 15, 0);
    const state = {
      ...initialState,
      isOnboarded: true,
      profile: {
        heightCm: 170,
        weightKg: 65,
        goalMode: "custom" as const,
        customGoalMl: 2000,
      },
      records: [
        {
          id: "r1",
          amountMl: 300,
          consumedAt: new Date(2026, 6, 15, 9, 0).toISOString(),
          containerId: null,
          containerName: "水杯",
          isDemo: false,
          goalMlAtTime: 1800,
        },
        {
          id: "r2",
          amountMl: 500,
          consumedAt: new Date(2026, 6, 15, 11, 0).toISOString(),
          containerId: null,
          containerName: "水壺",
          isDemo: false,
          goalMlAtTime: 2000,
        },
      ],
      aquarium: defaultAquariumState,
    };

    const buckets = buildSevenDayBuckets(state, reference);
    expect(buckets).toHaveLength(7);
    expect(buckets[6].key).toBe("2026-07-15");
    expect(buckets[6].total).toBe(800);
    expect(buckets[6].goal).toBe(1800);
    expect(buckets[6].records[0].id).toBe("r2");
  });
});

describe("TurnstileWidget 腳本失敗重試與語系切換", () => {
  it("首次載入腳本失敗時移除壞掉的 script，重試掛載後可成功渲染", async () => {
    const onToken = vi.fn();
    const onError = vi.fn();

    const first = render(
      <I18nProvider language="zh-TW">
        <TurnstileWidget
          siteKey="site-key"
          onToken={onToken}
          onError={onError}
        />
      </I18nProvider>,
    );

    const failedScript = document.getElementById("cloudflare-turnstile-script");
    expect(failedScript).not.toBeNull();
    failedScript?.dispatchEvent(new Event("error"));

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(document.getElementById("cloudflare-turnstile-script")).toBeNull();
    first.unmount();

    const renderMock = vi.fn().mockReturnValue("widget-1");
    const removeMock = vi.fn();
    const second = render(
      <I18nProvider language="zh-TW">
        <TurnstileWidget
          siteKey="site-key"
          onToken={onToken}
          onError={onError}
        />
      </I18nProvider>,
    );

    const retryScript = document.getElementById("cloudflare-turnstile-script");
    expect(retryScript).not.toBeNull();
    window.turnstile = { render: renderMock, remove: removeMock };
    retryScript?.dispatchEvent(new Event("load"));

    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(1));
    expect(renderMock.mock.calls[0][1].language).toBe("zh-tw");

    second.rerender(
      <I18nProvider language="en">
        <TurnstileWidget
          siteKey="site-key"
          onToken={onToken}
          onError={onError}
        />
      </I18nProvider>,
    );

    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(2));
    expect(onToken).toHaveBeenCalledWith("");
    expect(removeMock).toHaveBeenCalledWith("widget-1");
    expect(renderMock.mock.calls[1][1].language).toBe("en");
  });
});
