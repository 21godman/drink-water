import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCloudReminders } from "../src/useCloudReminders";

const supabaseMocks = vi.hoisted(() => ({
  getSupabaseClient: vi.fn(),
}));

vi.mock("../src/supabaseClient", () => ({
  cloudConfiguration: {
    supabaseUrl: "https://example.supabase.co",
    supabasePublishableKey: "sb_publishable_example",
    vapidPublicKey: "AQIDBA",
    turnstileSiteKey: "turnstile-example",
  },
  getSupabaseClient: supabaseMocks.getSupabaseClient,
  isCloudConfigured: true,
}));

function installPushBrowser(subscription: PushSubscription) {
  if (typeof subscription.toJSON !== "function") {
    Object.defineProperty(subscription, "toJSON", {
      value: () => ({ endpoint: subscription.endpoint }),
    });
  }
  vi.stubGlobal("Notification", {
    permission: "granted",
    requestPermission: vi.fn(),
  });
  vi.stubGlobal("PushManager", class PushManager {});
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: vi.fn().mockResolvedValue({
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue(subscription),
        },
      }),
    },
  });
}

function supabaseClient(
  disabledAt: string | null,
  nextReminderAt = "2026-08-29T05:30:00.000Z",
  preference: Record<string, unknown> | null = {
    enabled: true,
    start_time: "07:00:00",
    end_time: "23:00:00",
    interval_minutes: 60,
  },
) {
  const storedPreference = preference
    ? { ...preference, next_reminder_at: nextReminderAt }
    : null;
  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: "session" } },
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    functions: {
      invoke: vi.fn((
        name: string,
        options?: { body?: Record<string, unknown> },
      ): Promise<{ data: unknown; error: unknown }> => {
        if (name === "test-reminder") {
          return Promise.resolve({ data: { sent: true }, error: null });
        }
        if (name === "sync-reminder-settings") {
          const body = options?.body ?? {};
          return Promise.resolve({
            data: {
              settings: {
                enabled: body.enabled,
                start_time: body.startTime,
                end_time: body.endTime,
                interval_minutes: body.intervalMinutes,
                next_reminder_at: body.enabled ? nextReminderAt : null,
              },
            },
            error: null,
          });
        }
        return Promise.resolve({ data: {}, error: null });
      }),
    },
    from: vi.fn((table: string) => {
      if (table === "members") {
        return {
          select: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { role: "member" },
              error: null,
            }),
          })),
        };
      }
      if (table === "reminder_preferences") {
        return {
          select: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: storedPreference,
              error: null,
            }),
          })),
        };
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { disabled_at: disabledAt },
              error: null,
            }),
          })),
        })),
      };
    }),
  };
}

afterEach(() => {
  cleanup();
  supabaseMocks.getSupabaseClient.mockReset();
  localStorage.clear();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("useCloudReminders subscription reconciliation", () => {
  it("離線時保留既有狀態且不呼叫 Supabase", async () => {
    supabaseMocks.getSupabaseClient.mockReturnValue(supabaseClient(null));

    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: false, language: "zh-TW" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(supabaseMocks.getSupabaseClient).toHaveBeenCalledTimes(1);
    expect(supabaseMocks.getSupabaseClient.mock.results[0]?.value.auth.getSession)
      .not.toHaveBeenCalled();
  });

  it.each([
    { disabledAt: null, expected: true },
    { disabledAt: "2026-07-26T00:00:00.000Z", expected: false },
  ])(
    "依伺服器 disabled_at 判定 subscriptionActive=$expected",
    async ({ disabledAt, expected }) => {
      const subscription = {
        endpoint: "https://push.example/subscription",
        options: {
          applicationServerKey: new Uint8Array([1, 2, 3, 4]).buffer,
        },
      } as PushSubscription;
      installPushBrowser(subscription);
      supabaseMocks.getSupabaseClient.mockReturnValue(
        supabaseClient(disabledAt),
      );

      const { result } = renderHook(() =>
        useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
      );

      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.membershipRole).toBe("member");
      expect(result.current.subscriptionActive).toBe(expected);
      expect(result.current.nextReminderAt).toBe(
        "2026-08-29T05:30:00.000Z",
      );
      expect(result.current.serverSettings).toEqual({
        enabled: true,
        startTime: "07:00",
        endTime: "23:00",
        intervalMinutes: 60,
      });
    },
  );

  it("雲端沒有提醒設定時維持 null，不把本機誤判成已同步", async () => {
    supabaseMocks.getSupabaseClient.mockReturnValue(
      supabaseClient(null, "2026-08-29T05:30:00.000Z", null),
    );

    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.serverSettings).toBeNull();
    expect(result.current.nextReminderAt).toBeNull();
  });

  it("拒絕格式錯誤的雲端提醒設定", async () => {
    supabaseMocks.getSupabaseClient.mockReturnValue(
      supabaseClient(null, "2026-08-29T05:30:00.000Z", {
        enabled: true,
        start_time: "07:15:00",
        end_time: "23:00:00",
        interval_minutes: 60,
      }),
    );

    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("暫時無法讀取雲端提醒狀態");
    expect(result.current.serverSettings).toBeNull();
  });

  it("關閉成功後以伺服器回傳確認狀態並清除下次提醒", async () => {
    supabaseMocks.getSupabaseClient.mockReturnValue(supabaseClient(null));
    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.disableReminders({
        enabled: false,
        startTime: "07:00",
        endTime: "23:00",
        intervalMinutes: 60,
      });
    });

    expect(result.current.serverSettings?.enabled).toBe(false);
    expect(result.current.nextReminderAt).toBeNull();
  });

  it("關閉同步失敗時保留最後確認的雲端狀態", async () => {
    const client = supabaseClient(null);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);
    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    client.functions.invoke.mockImplementationOnce(() => Promise.resolve({
      data: null,
      error: new Error("sync failed"),
    }));

    await expect(act(async () => {
      await result.current.disableReminders({
        enabled: false,
        startTime: "07:00",
        endTime: "23:00",
        intervalMinutes: 60,
      });
    })).rejects.toThrow("無法同步提醒設定");

    expect(result.current.serverSettings?.enabled).toBe(true);
    expect(result.current.nextReminderAt).toBe(
      "2026-08-29T05:30:00.000Z",
    );
  });

  it("VAPID key 不一致時不把瀏覽器 subscription 視為 active", async () => {
    const client = supabaseClient(null);
    const subscription = {
      endpoint: "https://push.example/old-subscription",
      options: {
        applicationServerKey: new Uint8Array([9, 9, 9, 9]).buffer,
      },
    } as PushSubscription;
    installPushBrowser(subscription);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);

    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.subscriptionActive).toBe(false);
    expect(client.from).toHaveBeenCalledTimes(2);
  });

  it("測試通知只傳給目前瀏覽器的推播訂閱", async () => {
    const subscription = {
      endpoint: "https://push.example/current-subscription",
      options: {
        applicationServerKey: new Uint8Array([1, 2, 3, 4]).buffer,
      },
    } as PushSubscription;
    const client = supabaseClient(null);
    installPushBrowser(subscription);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);

    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.testReminder();
    });

    expect(client.functions.invoke).toHaveBeenCalledWith("test-reminder", {
      body: {
        endpoint: "https://push.example/current-subscription",
        language: "zh-TW",
      },
    });
  });

  it.each([
    {
      language: "zh-TW" as const,
      code: "rate_limited",
      expected: "嘗試次數過多，請 15 分鐘後再試",
    },
    {
      language: "en" as const,
      code: "rate_limited",
      expected: "Too many attempts. Please try again in 15 minutes.",
    },
    {
      language: "th" as const,
      code: "rate_limited",
      expected: "ลองหลายครั้งเกินไป โปรดลองอีกครั้งใน 15 นาที",
    },
    {
      language: "zh-TW" as const,
      code: "invalid_code",
      expected: "邀請碼無效、已使用或已過期",
    },
    {
      language: "en" as const,
      code: "invalid_code",
      expected: "Invite code is invalid, already used, or expired.",
    },
    {
      language: "th" as const,
      code: "invalid_code",
      expected: "รหัสเชิญไม่ถูกต้อง ถูกใช้ไปแล้ว หรือหมดอายุ",
    },
    {
      language: "en" as const,
      code: "server_error",
      expected: "Could not redeem the invite code.",
    },
    {
      language: "zh-TW" as const,
      code: "unknown_code",
      expected: "無法兌換邀請碼",
    },
  ])("兌換邀請碼遇到 $code 時依 $language 回傳對應錯誤訊息", async ({ language, code, expected }) => {
    const client = supabaseClient(null);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);
    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    client.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        context: new Response(
          JSON.stringify({ error: { code, message: "後端原始中文訊息" } }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      },
    });

    await expect(act(async () => {
      await result.current.redeemInvite("AAAA-BBBB-CCCC-DDDD-EEEE", "turnstile-token");
    })).rejects.toThrow(expected);
  });

  it.each([
    {
      language: "zh-TW" as const,
      expected: "這台裝置的通知連線已失效，請重新開啟提醒",
    },
    {
      language: "en" as const,
      expected: "This device's notification connection expired. Turn reminders on again.",
    },
    {
      language: "th" as const,
      expected: "การเชื่อมต่อการแจ้งเตือนของอุปกรณ์นี้หมดอายุแล้ว โปรดเปิดการแจ้งเตือนใหม่",
    },
  ])("測試通知遇到 subscription_expired 時依 $language 顯示翻譯訊息", async ({ language, expected }) => {
    const subscription = {
      endpoint: "https://push.example/current-subscription",
      options: {
        applicationServerKey: new Uint8Array([1, 2, 3, 4]).buffer,
      },
    } as PushSubscription;
    const client = supabaseClient(null);
    installPushBrowser(subscription);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);

    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    client.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        context: new Response(
          JSON.stringify({
            error: {
              code: "subscription_expired",
              message: "這台裝置的通知連線已失效，請重新開啟提醒。",
            },
          }),
          { status: 410, headers: { "Content-Type": "application/json" } },
        ),
      },
    });

    await expect(act(async () => {
      await result.current.testReminder();
    })).rejects.toThrow(expected);
  });

  it("PWA 語系改變後會更新推播語系", async () => {
    const subscription = {
      endpoint: "https://push.example/current-subscription",
      options: {
        applicationServerKey: new Uint8Array([1, 2, 3, 4]).buffer,
      },
    } as PushSubscription;
    const client = supabaseClient(null);
    installPushBrowser(subscription);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);

    const initialProps: { language: "zh-TW" | "en" | "th" } = {
      language: "zh-TW",
    };
    const { result, rerender } = renderHook(
      ({ language }: { language: "zh-TW" | "en" | "th" }) =>
        useCloudReminders({ isInstalled: true, isOnline: true, language }),
      { initialProps },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    client.functions.invoke.mockClear();

    rerender({ language: "en" });

    await waitFor(() =>
      expect(client.functions.invoke).toHaveBeenCalledWith("register-push", {
        body: {
          subscription: {
            endpoint: "https://push.example/current-subscription",
          },
          language: "en",
        },
      })
    );
  });

  it("離線時保留待清理旗標，恢復連線後自動解除雲端身分", async () => {
    const subscription = {
      endpoint: "https://push.example/subscription",
      options: {
        applicationServerKey: new Uint8Array([1, 2, 3, 4]).buffer,
      },
      unsubscribe: vi.fn().mockResolvedValue(true),
    } as unknown as PushSubscription;
    const client = supabaseClient(null);
    installPushBrowser(subscription);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);

    const { result, rerender } = renderHook(
      ({ isOnline }) =>
        useCloudReminders({ isInstalled: true, isOnline, language: "zh-TW" }),
      { initialProps: { isOnline: false } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      result.current.prepareCloudIdentityRemoval();
      await result.current.removeCloudIdentity();
    });
    expect(result.current.cloudCleanupPending).toBe(true);
    expect(client.functions.invoke).not.toHaveBeenCalled();

    rerender({ isOnline: true });

    await waitFor(() =>
      expect(result.current.cloudCleanupPending).toBe(false),
    );
    expect(client.functions.invoke).toHaveBeenCalledWith("register-push", {
      method: "DELETE",
    });
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
    expect(client.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("讀取裝置清單並移除指定裝置，伺服器拒絕時回報錯誤", async () => {
    const client = supabaseClient(null);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);
    const { result } = renderHook(() =>
      useCloudReminders({ isInstalled: true, isOnline: true, language: "zh-TW" }),
    );
    await waitFor(() => expect(result.current.membershipRole).toBe("member"));

    client.functions.invoke.mockResolvedValueOnce({ data: { members: [] }, error: null });
    expect(await result.current.listMembers()).toEqual([]);
    expect(client.functions.invoke).toHaveBeenLastCalledWith("members", { method: "GET" });

    client.functions.invoke.mockResolvedValueOnce({ data: { removed: true }, error: null });
    await result.current.removeMember("member-id");
    expect(client.functions.invoke).toHaveBeenLastCalledWith("members", {
      method: "DELETE", body: { memberId: "member-id" },
    });

    client.functions.invoke.mockResolvedValue({ data: null, error: new Error("403") });
    await expect(result.current.listMembers()).rejects.toThrow("無法讀取裝置清單");
    await expect(result.current.removeMember("member-id")).rejects.toThrow("無法移除這台裝置");
  });

  describe("清除雲端身分", () => {
    async function setup() {
      const subscription = {
        endpoint: "https://push.example/subscription",
        options: {
          applicationServerKey: new Uint8Array([1, 2, 3, 4]).buffer,
        },
        unsubscribe: vi.fn().mockResolvedValue(true),
      };
      const client = supabaseClient(null);
      installPushBrowser(subscription as unknown as PushSubscription);
      supabaseMocks.getSupabaseClient.mockReturnValue(client);
      const initialProps: { language: "zh-TW" | "en" } = { language: "en" };
      const { result, rerender } = renderHook(
        ({ language }: { language: "zh-TW" | "en" }) =>
          useCloudReminders({ isInstalled: true, isOnline: true, language }),
        { initialProps },
      );
      await waitFor(() => expect(result.current.subscriptionActive).toBe(true));
      await waitFor(() => expect(client.functions.invoke).toHaveBeenCalled());
      client.functions.invoke.mockClear();
      const clear = () => act(async () => {
        result.current.prepareCloudIdentityRemoval();
        await result.current.removeCloudIdentity();
      });
      return { subscription, client, result, rerender, clear };
    }

    it("登入已失效時仍會關掉這台的推播", async () => {
      const { subscription, client, result, clear } = await setup();
      client.auth.getSession.mockResolvedValue({ data: { session: null } });
      await clear();
      expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
      expect(result.current.cloudCleanupPending).toBe(false);
      expect(result.current.membershipRole).toBeNull();
    });

    it("伺服器拒絕時仍會關掉這台的推播，並保留重試", async () => {
      const { subscription, client, result, clear } = await setup();
      client.functions.invoke.mockResolvedValue({ data: null, error: new Error("401") });
      await clear();
      expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
      expect(client.auth.signOut).not.toHaveBeenCalled();
      expect(result.current.cloudCleanupPending).toBe(true);
    });

    it("瀏覽器解除失敗時仍刪除雲端資料，並保留重試", async () => {
      const { subscription, client, result, clear } = await setup();
      subscription.unsubscribe.mockRejectedValue(new Error("push service unavailable"));
      await clear();
      expect(client.functions.invoke).toHaveBeenCalledWith("register-push", { method: "DELETE" });
      expect(client.auth.signOut).toHaveBeenCalledTimes(1);
      expect(result.current.cloudCleanupPending).toBe(true);
    });

    it("網路失敗讀不到登入狀態時，不會誤判為已清除", async () => {
      const { client, result, clear } = await setup();
      client.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: new AuthRetryableFetchError("offline", 0),
      } as never);
      await clear();
      expect(result.current.cloudCleanupPending).toBe(true);
    });

    it("清除途中語言改變，只清除一次，也不會重新登記推播", async () => {
      const { client, result, rerender } = await setup();
      let finishDelete = () => {};
      client.functions.invoke.mockImplementation(() => new Promise((resolve) => {
        finishDelete = () => resolve({ data: {}, error: null });
      }));
      let removal = Promise.resolve();
      act(() => {
        result.current.prepareCloudIdentityRemoval();
        removal = result.current.removeCloudIdentity();
      });
      await waitFor(() => expect(client.functions.invoke).toHaveBeenCalled());
      rerender({ language: "zh-TW" });
      await act(async () => {
        await Promise.resolve();
        finishDelete();
        await removal;
      });
      expect(client.functions.invoke.mock.calls).toEqual([
        ["register-push", { method: "DELETE" }],
      ]);
      expect(result.current.cloudCleanupPending).toBe(false);
    });
  });

  it("切換語系時只更新推播語系，不會重新查詢雲端資料表", async () => {
    const subscription = {
      endpoint: "https://push.example/subscription",
      options: {
        applicationServerKey: new Uint8Array([1, 2, 3, 4]).buffer,
      },
      unsubscribe: vi.fn().mockResolvedValue(true),
    };
    const client = supabaseClient(null);
    installPushBrowser(subscription as unknown as PushSubscription);
    supabaseMocks.getSupabaseClient.mockReturnValue(client);

    const initialProps: { language: "zh-TW" | "en" } = { language: "zh-TW" };
    const { result, rerender } = renderHook(
      ({ language }: { language: "zh-TW" | "en" }) =>
        useCloudReminders({ isInstalled: true, isOnline: true, language }),
      { initialProps },
    );

    await waitFor(() => expect(result.current.subscriptionActive).toBe(true));
    await waitFor(() => expect(client.functions.invoke).toHaveBeenCalledTimes(1));

    const initialFromCalls = client.from.mock.calls.length;
    rerender({ language: "en" });

    await waitFor(() => expect(client.functions.invoke).toHaveBeenCalledTimes(2));
    expect(client.from.mock.calls.length).toBe(initialFromCalls);
    expect(client.functions.invoke).toHaveBeenLastCalledWith("register-push", {
      body: { subscription: { endpoint: subscription.endpoint }, language: "en" },
    });
  });
});
