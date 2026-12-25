import { IDBFactory } from "fake-indexeddb";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultAquariumState } from "../src/aquarium";
import { defaultReminderSettings } from "../src/appState";
import * as storage from "../src/indexedDb";
import { LANGUAGE_CACHE_KEY, usePersistentAppState } from "../src/usePersistentAppState";
import type { AppState, DrinkRecord } from "../src/types";

const fixture: AppState = {
  isOnboarded: true,
  profile: { heightCm: 170, weightKg: 65, goalMode: "formula", customGoalMl: null },
  containers: [{ id: "cup", name: "杯子", volumeMl: 250 }],
  records: [], language: "zh-TW", reminderSettings: defaultReminderSettings,
  aquarium: defaultAquariumState,
};
const record = (id: string, amountMl = 250): DrinkRecord => ({
  id, amountMl, consumedAt: new Date().toISOString(), containerId: "cup",
  containerName: "杯子", isDemo: false, goalMlAtTime: 2350,
});

class TestChannel {
  static peers = new Set<TestChannel>();
  onmessage: (() => void) | null = null;
  constructor(public name: string) { TestChannel.peers.add(this); }
  postMessage() {
    for (const peer of TestChannel.peers) {
      if (peer !== this && peer.name === this.name) {
        queueMicrotask(() => { if (TestChannel.peers.has(peer)) peer.onmessage?.(); });
      }
    }
  }
  close() { TestChannel.peers.delete(this); }
}

beforeEach(async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("BroadcastChannel", TestChannel);
  await storage.saveAppState(fixture);
});
afterEach(() => { cleanup(); localStorage.clear(); TestChannel.peers.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function twoTabs() {
  const a = renderHook(usePersistentAppState);
  const b = renderHook(usePersistentAppState);
  await waitFor(() => {
    expect(a.result.current.status).toBe("ready");
    expect(b.result.current.status).toBe("ready");
  });
  return { a, b };
}

describe("multiple-tab persistence", () => {
  it("兩分頁各記一杯，立即顯示並同步保留兩筆", async () => {
    const { a, b } = await twoTabs();
    act(() => {
      a.result.current.dispatch({ type: "addRecord", record: record("A") });
      b.result.current.dispatch({ type: "addRecord", record: record("B") });
    });
    expect(a.result.current.state.records).toHaveLength(1);
    expect(b.result.current.state.records).toHaveLength(1);
    await waitFor(() => {
      expect(a.result.current.state.records).toHaveLength(2);
      expect(b.result.current.state.records).toHaveLength(2);
    });
    expect((await storage.loadAppState())?.records.map(r => r.id).sort()).toEqual(["A", "B"]);
  });

  it("失敗操作可重試，保留其他分頁的新紀錄且不重複新增", async () => {
    const { a, b } = await twoTabs();
    vi.spyOn(storage, "commitAppActions").mockRejectedValueOnce(new Error("storage unavailable"));
    act(() => a.result.current.dispatch({ type: "addRecord", record: record("A") }));
    await waitFor(() => expect(a.result.current.storageError).toBe("storage unavailable"));
    act(() => b.result.current.dispatch({ type: "addRecord", record: record("B") }));
    await waitFor(() => expect(a.result.current.state.records).toHaveLength(2));
    expect(a.result.current.storageError).toBe("storage unavailable");
    act(() => { a.result.current.retrySave(); a.result.current.retrySave(); });
    await waitFor(() => expect(a.result.current.storageError).toBeNull());
    expect((await storage.loadAppState())?.records.map(r => r.id).sort()).toEqual(["A", "B"]);
  });

  it("同筆資料最後保存者生效，刪除後的舊修改不會復活", async () => {
    const { resetId } = await storage.loadAppSnapshot();
    await storage.commitAppActions([{ type: "addRecord", record: record("A") }], resetId);
    await storage.commitAppActions([{ type: "updateRecord", record: record("A", 300) }], resetId);
    await storage.commitAppActions([{ type: "updateRecord", record: record("A", 400) }], resetId);
    expect((await storage.loadAppState())?.records[0].amountMl).toBe(400);
    await storage.commitAppActions([{ type: "deleteRecord", id: "A" }], resetId);
    await storage.commitAppActions([{ type: "updateRecord", record: record("A", 500) }], resetId);
    expect((await storage.loadAppState())?.records).toEqual([]);
  });

  it("清除會同步到其他分頁", async () => {
    const { a, b } = await twoTabs();
    await act(() => a.result.current.clearLocalData());
    await waitFor(() => expect(b.result.current.state.isOnboarded).toBe(false));
    expect(await storage.loadAppState()).toBeNull();
  });

  it("沒有分頁通知時，清除前的待存操作也不能寫回新設定", async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    const { a, b } = await twoTabs();
    vi.spyOn(storage, "commitAppActions").mockRejectedValueOnce(new Error("offline storage"));
    act(() => b.result.current.dispatch({ type: "addRecord", record: record("old") }));
    await waitFor(() => expect(b.result.current.storageError).not.toBeNull());
    await act(() => a.result.current.clearLocalData());
    act(() => a.result.current.dispatch({
      type: "completeSetup", profile: fixture.profile!,
      container: { id: "new", name: "新杯", volumeMl: 400 },
    }));
    await waitFor(async () => expect((await storage.loadAppState())?.containers[0].id).toBe("new"));
    act(() => b.result.current.retrySave());
    await waitFor(() => expect(b.result.current.state.containers[0]?.id).toBe("new"));
    expect(b.result.current.state.records).toEqual([]);
    expect((await storage.loadAppState())?.records).toEqual([]);
  });

  it("沒有分頁通知時，回到 App 仍會讀到其他分頁的新資料", async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    const { a, b } = await twoTabs();
    act(() => a.result.current.dispatch({ type: "addRecord", record: record("A") }));
    await waitFor(async () => expect((await storage.loadAppState())?.records).toHaveLength(1));
    expect(b.result.current.state.records).toHaveLength(0);
    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(b.result.current.state.records).toHaveLength(1));
  });

  it("其他分頁更新時，不會吃掉尚未保存的畫面操作", async () => {
    const { a, b } = await twoTabs();
    const commit = storage.commitAppActions;
    let resume!: () => void;
    const gate = new Promise<void>(resolve => { resume = resolve; });
    vi.spyOn(storage, "commitAppActions").mockImplementationOnce(async (...args) => {
      await gate;
      return commit(...args);
    });
    act(() => a.result.current.dispatch({ type: "addRecord", record: record("A") }));
    act(() => b.result.current.dispatch({ type: "addRecord", record: record("B") }));
    await waitFor(() => expect(a.result.current.state.records).toHaveLength(2));
    await act(async () => { resume(); await gate; });
    await waitFor(() => expect(b.result.current.state.records).toHaveLength(2));
    expect((await storage.loadAppState())?.records).toHaveLength(2);
  });

  it("較舊的保存回應晚到，畫面仍採用另一分頁最後保存的修改", async () => {
    await storage.saveAppState({ ...fixture, records: [record("A")] });
    const { a, b } = await twoTabs();
    const commit = storage.commitAppActions;
    let resume!: () => void;
    const gate = new Promise<void>(resolve => { resume = resolve; });
    vi.spyOn(storage, "commitAppActions").mockImplementationOnce(async (...args) => {
      const saved = await commit(...args);
      await gate;
      return saved;
    });
    act(() => a.result.current.dispatch({ type: "updateRecord", record: record("A", 300) }));
    await waitFor(async () => expect((await storage.loadAppState())?.records[0].amountMl).toBe(300));
    act(() => b.result.current.dispatch({ type: "updateRecord", record: record("A", 400) }));
    await waitFor(() => expect(b.result.current.state.records[0].amountMl).toBe(400));
    // Force A to observe revision B before its own earlier response arrives.
    const load = storage.loadAppSnapshot;
    let observedNewer = false;
    vi.spyOn(storage, "loadAppSnapshot").mockImplementation(async () => {
      const snapshot = await load();
      if (snapshot.state?.records[0]?.amountMl === 400) observedNewer = true;
      return snapshot;
    });
    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(observedNewer).toBe(true));
    expect(a.result.current.state.records[0].amountMl).toBe(300);
    await act(async () => { resume(); await gate; });
    await waitFor(() => expect(a.result.current.state.records[0].amountMl).toBe(400));
  });

  it("同時修改不同紀錄、刪除另一筆，彼此變更皆保留", async () => {
    await storage.saveAppState({ ...fixture, records: [record("A"), record("B")] });
    const { resetId } = await storage.loadAppSnapshot();
    await Promise.all([
      storage.commitAppActions([{ type: "updateRecord", record: record("A", 500) }], resetId),
      storage.commitAppActions([{ type: "deleteRecord", id: "B" }], resetId),
    ]);
    expect((await storage.loadAppState())?.records.map(({ id, amountMl }) => ({ id, amountMl })))
      .toEqual([{ id: "A", amountMl: 500 }]);
  });

  it.each([1, 2])("升級保留 version %i 資料，舊版客戶端無法再覆寫", async (oldVersion) => {
    const oldState: AppState = {
      ...fixture,
      aquarium: {
        ...defaultAquariumState,
        dailyProgress: { "2026-01-02": { totalMl: 2400, goalMl: 2350 } },
        equippedCompanionIds: ["clownfish_cat"],
      },
    };
    vi.stubGlobal("indexedDB", new IDBFactory());
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("drink-water", oldVersion);
      request.onupgradeneeded = () => request.result.createObjectStore("app-state", { keyPath: "key" });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("app-state", "readwrite");
        tx.objectStore("app-state").put({ key: "current", value: oldState });
        tx.oncomplete = () => { db.close(); resolve(); };
      };
    });
    const upgraded = await storage.loadAppSnapshot();
    expect(upgraded.state).toEqual(oldState);
    expect(upgraded.resetId).toBe("legacy");
    await expect(new Promise((resolve, reject) => {
      const old = indexedDB.open("drink-water", oldVersion);
      old.onsuccess = () => { old.result.close(); resolve(undefined); };
      old.onerror = () => reject(old.error);
    })).rejects.toMatchObject({ name: "VersionError" });
  });

  it("StorageError 依目前語系翻譯，切換語系時即時更新", async () => {
    await storage.saveAppState({ ...fixture, language: "en" });
    const { result } = renderHook(usePersistentAppState);
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBe("en");

    vi.spyOn(storage, "commitAppActions").mockRejectedValueOnce(new storage.StorageError("save_failed"));
    act(() => result.current.dispatch({ type: "addRecord", record: record("A") }));
    await waitFor(() => expect(result.current.storageError).toBe("Could not save local data."));

    act(() => result.current.dispatch({ type: "setLanguage", language: "th" }));
    await waitFor(() => expect(result.current.storageError).toBe("ไม่สามารถบันทึกข้อมูลในอุปกรณ์ได้"));
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBe("th");

    act(() => result.current.dispatch({ type: "setLanguage", language: "zh-TW" }));
    await waitFor(() => expect(result.current.storageError).toBe("無法保存本機資料"));
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBe("zh-TW");
  });

  it("clearLocalData 失敗時依目前語系拋出錯誤，成功時清除語系快取", async () => {
    await storage.saveAppState({ ...fixture, language: "en" });
    const { result } = renderHook(usePersistentAppState);
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBe("en");

    vi.spyOn(storage, "clearAppSnapshot").mockRejectedValueOnce(new storage.StorageError("clear_failed"));
    let caught: unknown;
    await act(async () => {
      try {
        await result.current.clearLocalData();
      } catch (error) {
        caught = error;
      }
    });
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toBe("Could not clear local data.");
    expect(result.current.storageError).toBe("Could not clear local data.");
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBe("en");

    await act(() => result.current.clearLocalData());
    expect(localStorage.getItem(LANGUAGE_CACHE_KEY)).toBeNull();
  });
});
