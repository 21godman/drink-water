import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialState } from "../src/appState";
import { loadAppState, saveAppState } from "../src/indexedDb";
import {
  CURRENT_STORAGE_EPOCH,
  resetLegacyStorageIfNeeded,
  STORAGE_EPOCH_KEY,
} from "../src/storageEpochReset";

describe("resetLegacyStorageIfNeeded", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("clears legacy IndexedDB, app/Supabase localStorage keys, and push subscriptions on first v2 launch", async () => {
    await saveAppState({
      ...initialState,
      profile: {
        heightCm: 170,
        weightKg: 65,
        goalMode: "formula",
        customGoalMl: null,
      },
      containers: [{ id: "c1", name: "馬克杯", volumeMl: 300 }],
    });

    window.localStorage.setItem(
      "drink-water:pwa-install-prompt-dismissed",
      "true",
    );
    window.localStorage.setItem(
      "drink-water:pending-cloud-cleanup",
      "2026-12-20T00:00:00.000Z",
    );
    window.localStorage.setItem(
      "sb-myprojref-auth-token",
      JSON.stringify({ access_token: "old-token" }),
    );
    window.localStorage.setItem(
      "sb-myprojref-auth-token-code-verifier",
      "verifier",
    );
    // Keys belonging to other projects on the same origin must remain untouched.
    window.localStorage.setItem("other-site:preference", "keep-me");
    window.localStorage.setItem("sb-otherproj-auth-token", "keep-other-sb");

    const unsubscribePush = vi.fn().mockResolvedValue(undefined);

    const result = await resetLegacyStorageIfNeeded({
      supabaseUrl: "https://myprojref.supabase.co",
      unsubscribePush,
    });

    expect(result).toEqual({ didReset: true });
    expect(await loadAppState()).toBeNull();
    expect(unsubscribePush).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(STORAGE_EPOCH_KEY)).toBe(
      CURRENT_STORAGE_EPOCH,
    );
    expect(
      window.localStorage.getItem("drink-water:pwa-install-prompt-dismissed"),
    ).toBeNull();
    expect(
      window.localStorage.getItem("drink-water:pending-cloud-cleanup"),
    ).toBeNull();
    expect(window.localStorage.getItem("sb-myprojref-auth-token")).toBeNull();
    expect(
      window.localStorage.getItem("sb-myprojref-auth-token-code-verifier"),
    ).toBeNull();
    expect(window.localStorage.getItem("other-site:preference")).toBe(
      "keep-me",
    );
    expect(window.localStorage.getItem("sb-otherproj-auth-token")).toBe(
      "keep-other-sb",
    );
  });

  it("does not clear data again once the current storage epoch is recorded", async () => {
    window.localStorage.setItem(STORAGE_EPOCH_KEY, CURRENT_STORAGE_EPOCH);
    window.localStorage.setItem("sb-myprojref-auth-token", "new-session");
    await saveAppState({
      ...initialState,
      profile: {
        heightCm: 175,
        weightKg: 70,
        goalMode: "formula",
        customGoalMl: null,
      },
      containers: [{ id: "c2", name: "水壺", volumeMl: 600 }],
    });

    const unsubscribePush = vi.fn().mockResolvedValue(undefined);

    const result = await resetLegacyStorageIfNeeded({
      supabaseUrl: "https://myprojref.supabase.co",
      unsubscribePush,
    });

    expect(result).toEqual({ didReset: false });
    expect(unsubscribePush).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("sb-myprojref-auth-token")).toBe(
      "new-session",
    );
    const saved = await loadAppState();
    expect(saved?.profile?.heightCm).toBe(175);
  });

  it("skips reset safely when localStorage is unavailable", async () => {
    const clearLocalSnapshot = vi.fn().mockResolvedValue(undefined);
    const throwingStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
    } as unknown as Storage;

    const result = await resetLegacyStorageIfNeeded({
      storage: throwingStorage,
      clearLocalSnapshot,
    });

    expect(result).toEqual({ didReset: false });
    expect(clearLocalSnapshot).not.toHaveBeenCalled();
  });

  it("does not record the epoch if IndexedDB cleanup fails so it can retry next launch", async () => {
    const result = await resetLegacyStorageIfNeeded({
      clearLocalSnapshot: vi.fn().mockRejectedValue(new Error("IDB failure")),
      unsubscribePush: vi.fn().mockResolvedValue(undefined),
    });

    expect(result).toEqual({ didReset: false });
    expect(window.localStorage.getItem(STORAGE_EPOCH_KEY)).toBeNull();
  });

  it("still completes reset when push unsubscribe rejects", async () => {
    const result = await resetLegacyStorageIfNeeded({
      clearLocalSnapshot: vi.fn().mockResolvedValue(undefined),
      unsubscribePush: vi.fn().mockRejectedValue(new Error("Push unavailable")),
    });

    expect(result).toEqual({ didReset: true });
    expect(window.localStorage.getItem(STORAGE_EPOCH_KEY)).toBe(
      CURRENT_STORAGE_EPOCH,
    );
  });
});
