import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { createMaxAquariumDemoState } from "../src/devMaxDemo";
import type { PersistentAppState } from "../src/usePersistentAppState";

const mocks = vi.hoisted(() => ({
  needRefresh: true,
  storageError: null as string | null,
  updateServiceWorker: vi.fn(),
}));

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({
    offlineReady: useState(false),
    needRefresh: useState(mocks.needRefresh),
    updateServiceWorker: mocks.updateServiceWorker,
  }),
}));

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

vi.mock("../src/usePersistentAppState", () => ({
  usePersistentAppState: (): PersistentAppState => ({
    state: { ...createMaxAquariumDemoState(), language: "zh-TW" },
    dispatch: () => undefined,
    status: "ready",
    storageError: mocks.storageError,
    retryLoad: () => undefined,
    retrySave: () => undefined,
    clearLocalData: async () => undefined,
  }),
}));

beforeEach(() => {
  mocks.needRefresh = true;
  mocks.storageError = null;
  mocks.updateServiceWorker.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("更新彈窗", () => {
  it("沒有新版本時不顯示", () => {
    mocks.needRefresh = false;
    render(<App />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("有新版本時只詢問，按下「更新」才更新", async () => {
    const serviceWorker = Object.assign(new EventTarget(), {
      getRegistration: vi.fn().mockResolvedValue({ waiting: {} }),
    });
    const listen = vi.spyOn(serviceWorker, "addEventListener");
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: serviceWorker,
    });
    render(<App />);

    expect(screen.getByRole("alertdialog", { name: "有新版本了" })).toBeTruthy();
    expect(mocks.updateServiceWorker).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "更新" }));
    await waitFor(() =>
      expect(mocks.updateServiceWorker).toHaveBeenCalledOnce(),
    );
    // The page reloads once the new version takes over.
    expect(listen).toHaveBeenCalledWith(
      "controllerchange",
      expect.any(Function),
      { once: true },
    );
  });

  it("不能關閉：沒有其他按鈕，按 Esc 或點背景都還在", () => {
    render(<App />);
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getAllByRole("button")).toHaveLength(1);

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.mouseDown(dialog.parentElement!);

    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(mocks.updateServiceWorker).not.toHaveBeenCalled();
  });

  it("有變更還沒保存時先顯示保存錯誤，不跳更新彈窗", () => {
    mocks.storageError = "寫入失敗";
    render(<App />);

    expect(screen.getByText(/本次變更尚未保存/)).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
