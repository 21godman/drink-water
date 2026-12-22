import "fake-indexeddb/auto";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { useCountUp } from "../src/hooks/useCountUp";
import { useDayRollover } from "../src/hooks/useDayRollover";
import { clearAppState } from "../src/indexedDb";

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

afterEach(async () => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await new Promise((resolve) => setTimeout(resolve, 25));
  await clearAppState();
});

async function waitForOnboarding() {
  await screen.findByRole("heading", { name: /找到適合你的/ });
}

async function completeSetupWithPreset() {
  await waitForOnboarding();
  fireEvent.change(screen.getByRole("spinbutton", { name: /身高/ }), {
    target: { value: "170" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: /體重/ }), {
    target: { value: "65" },
  });
  fireEvent.click(screen.getByRole("button", { name: /隨行杯 500 mL/ }));
  fireEvent.click(screen.getByRole("button", { name: /開始記錄喝水/ }));
  await screen.findByRole("heading", { name: "今天也好好喝水" });
}

describe("UX upgrades", () => {
  it("Onboarding 點擊常見容器範本可自動填入名稱與容量並完成設定", async () => {
    render(<App />);
    await waitForOnboarding();

    fireEvent.click(screen.getByRole("button", { name: /馬克杯 300 mL/ }));
    expect(
      (screen.getByRole("textbox", { name: /容器名稱/ }) as HTMLInputElement)
        .value,
    ).toBe("馬克杯");
    expect(
      (screen.getByRole("spinbutton", { name: /容量/ }) as HTMLInputElement)
        .value,
    ).toBe("300");

    fireEvent.change(screen.getByRole("spinbutton", { name: /身高/ }), {
      target: { value: "165" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: /體重/ }), {
      target: { value: "55" },
    });
    fireEvent.click(screen.getByRole("button", { name: /開始記錄喝水/ }));

    expect(
      await screen.findByRole("button", { name: /馬克杯 300 mL，記錄喝水/ }),
    ).toBeTruthy();
  });

  it("快速記水後顯示 Undo Toast，點擊復原立即撤銷紀錄", async () => {
    render(<App />);
    await completeSetupWithPreset();

    fireEvent.click(
      screen.getByRole("button", { name: /隨行杯 500 mL，記錄喝水/ }),
    );
    expect(screen.getByLabelText(/今日已喝 500 mL/)).toBeTruthy();
    expect(screen.getByText(/已記錄 隨行杯 \+500 mL/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "復原" }));
    expect(screen.getByLabelText(/今日已喝 0 mL/)).toBeTruthy();
    expect(screen.getByText("第一杯水，從現在開始")).toBeTruthy();
  });

  it("點擊自訂容量可快速選擇預設或輸入任意水量並記錄", async () => {
    render(<App />);
    await completeSetupWithPreset();

    fireEvent.click(screen.getByRole("button", { name: /自訂容量/ }));
    const dialog = screen.getByRole("dialog", { name: "記錄自訂水量" });
    fireEvent.click(within(dialog).getByRole("button", { name: "350 mL" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "加入紀錄" }));

    expect(screen.getByLabelText(/今日已喝 350 mL/)).toBeTruthy();
    expect(screen.getByText(/已記錄 自訂容量 \+350 mL/)).toBeTruthy();
  });

  it("自訂容量四捨五入後不足 1 mL 時顯示錯誤，不會寫入紀錄", async () => {
    render(<App />);
    await completeSetupWithPreset();

    fireEvent.click(screen.getByRole("button", { name: /自訂容量/ }));
    const dialog = screen.getByRole("dialog", { name: "記錄自訂水量" });
    fireEvent.change(within(dialog).getByRole("spinbutton"), {
      target: { value: "0.35" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "加入紀錄" }));

    expect(within(dialog).getByRole("alert").textContent).toBe(
      "請輸入至少 1 mL 的容量。",
    );
    expect(screen.getByLabelText(/今日已喝 0 mL/)).toBeTruthy();
    expect(screen.queryByText(/已記錄 自訂容量/)).toBeNull();
  });

  it("歷史頁可點擊前一天柱狀圖並補記過去 6 天內的紀錄", async () => {
    render(<App />);
    await completeSetupWithPreset();

    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    fireEvent.click(within(nav).getByRole("button", { name: /歷史/ }));
    expect(screen.getByRole("heading", { name: "喝水趨勢" })).toBeTruthy();

    const chartGroup = screen.getByRole("group", {
      name: /最近 7 天飲水圖表/,
    });
    const dayButtons = within(chartGroup).getAllByRole("button");
    expect(dayButtons).toHaveLength(7);

    // 點擊昨天（第 6 根柱子）
    fireEvent.click(dayButtons[5]);
    fireEvent.click(screen.getByRole("button", { name: /補記/ }));
    const dialog = screen.getByRole("dialog", { name: "補記這一天" });
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: /飲水量/ }), {
      target: { value: "400" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "儲存補記" }));

    expect(screen.getByText("已喝 400 / 目標 2350 mL")).toBeTruthy();
    expect(screen.queryByText(/2,350/)).toBeNull();
    expect(screen.getByText("補記飲水")).toBeTruthy();
  });

  it("useDayRollover 在跨午夜後會更新 todayKey", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50));

    const { result } = renderHook(() => useDayRollover());
    expect(result.current.todayKey).toBe("2026-12-20");

    act(() => {
      vi.advanceTimersByTime(15_000);
    });

    expect(result.current.todayKey).toBe("2026-12-21");
  });

  it("useDayRollover 在跨小時與切回前景時會更新時間", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 11, 59, 50));

    const { result } = renderHook(() => useDayRollover());
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(result.current.now.getHours()).toBe(12);

    // 背景中的計時器可能被暫停，切回前景時仍要補上。
    vi.setSystemTime(new Date(2026, 11, 20, 21, 0, 0));
    act(() => {
      fireEvent.focus(window);
    });
    expect(result.current.now.getHours()).toBe(21);
  });

  it("useCountUp 第一格時間早於起點時，數字不會倒退", () => {
    vi.stubEnv("MODE", "development");
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    vi.stubGlobal("cancelAnimationFrame", () => undefined);

    const { result, rerender } = renderHook(({ target }) => useCountUp(target), {
      initialProps: { target: 6000 },
    });
    rerender({ target: 7000 });
    act(() => frames[0](performance.now() - 1_000));
    expect(result.current).toBe(6000);
    act(() => frames[1](performance.now() + 1_000));
    expect(result.current).toBe(7000);
  });

  it("當天已有紀錄時調低目標，今日與水族箱都沿用當天目標並說明明天生效", async () => {
    render(<App />);
    await completeSetupWithPreset();
    fireEvent.click(
      screen.getByRole("button", { name: /隨行杯 500 mL，記錄喝水/ }),
    );

    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    fireEvent.click(within(nav).getByRole("button", { name: /設定/ }));
    fireEvent.click(screen.getByRole("radio", { name: "自訂目標" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /自訂每日目標/ }), {
      target: { value: "500" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存個人設定" }));
    expect(screen.getByText(/新目標明天開始計算/)).toBeTruthy();

    fireEvent.click(within(nav).getByRole("button", { name: /今日/ }));
    expect(
      screen.getByLabelText("今日已喝 500 mL，每日目標 2350 mL"),
    ).toBeTruthy();
    fireEvent.click(within(nav).getByRole("button", { name: /水族箱/ }));
    expect(screen.getByText("今天再喝 1850 mL 就達標囉")).toBeTruthy();
    fireEvent.click(within(nav).getByRole("button", { name: /歷史/ }));
    expect(screen.getByText(/今日目標 2350/)).toBeTruthy();
  });

  it("切換視窗重新讀取資料時，設定頁保留尚未儲存的輸入", async () => {
    render(<App />);
    await completeSetupWithPreset();
    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    fireEvent.click(within(nav).getByRole("button", { name: /設定/ }));
    const height = screen.getByRole("spinbutton", {
      name: /身高/,
    }) as HTMLInputElement;
    fireEvent.change(height, { target: { value: "188" } });

    await act(async () => {
      fireEvent.focus(window);
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(height.value).toBe("188");
  });

  it("歷史頁與設定頁皆顯示鯊魚貓陪伴卡片", async () => {
    render(<App />);
    await completeSetupWithPreset();

    const nav = screen.getByRole("navigation", { name: "主要導覽" });
    fireEvent.click(within(nav).getByRole("button", { name: /歷史/ }));
    expect(screen.getByText("鯊魚貓小日記")).toBeTruthy();

    fireEvent.click(within(nav).getByRole("button", { name: /設定/ }));
    expect(screen.getByText("你的補水小管家")).toBeTruthy();
  });
});
