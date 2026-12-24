import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultReminderSettings } from "../src/appState";
import CloudReminderCard, { OwnerInviteCard } from "../src/CloudReminderCard";
import type { CloudReminders } from "../src/cloudTypes";
import MemberDevicesCard from "../src/MemberDevicesCard";
import {
  clearPendingCloudCleanup,
  hasPendingCloudCleanup,
  isCompleteInviteCode,
  normalizeInviteCode,
  pushSubscriptionUsesVapidKey,
  reminderSettingsPayload,
  scheduleCloudCleanup,
  urlBase64ToUint8Array,
} from "../src/cloudUtils";
import {
  isPushEndpoint,
  isPushSubscriptionInput,
  isReminderSettingsInput,
  isUuid,
} from "../supabase/functions/_shared/validation";

function cloud(overrides: Partial<CloudReminders> = {}): CloudReminders {
  return {
    configured: true,
    loading: false,
    busy: false,
    membershipRole: "member",
    notificationPermission: "default",
    subscriptionActive: false,
    serverSettings: null,
    nextReminderAt: null,
    cloudCleanupPending: false,
    generatedInvite: null,
    error: null,
    redeemInvite: vi.fn(),
    createInvite: vi.fn(),
    clearGeneratedInvite: vi.fn(),
    listMembers: vi.fn(),
    removeMember: vi.fn(),
    enableReminders: vi.fn(),
    disableReminders: vi.fn(),
    saveReminderSettings: vi.fn(),
    testReminder: vi.fn(),
    prepareCloudIdentityRemoval: vi.fn(() => true),
    cancelCloudIdentityRemoval: vi.fn(),
    removeCloudIdentity: vi.fn(),
    clearError: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  clearPendingCloudCleanup();
});

describe("cloud reminder helpers", () => {
  it("格式化邀請碼並忽略非十六進位字元", () => {
    expect(normalizeInviteCode("ab cd-ef12_3456 789a bcde")).toBe(
      "ABCD-EF12-3456-789A-BCDE",
    );
    expect(isCompleteInviteCode("abcd-ef12-3456-789a-bcde")).toBe(true);
    expect(isCompleteInviteCode("ABCD-EF12")).toBe(false);
  });

  it("把 VAPID URL-safe base64 轉為訂閱用位元組", () => {
    expect(Array.from(urlBase64ToUint8Array("AQIDBA"))).toEqual([1, 2, 3, 4]);
  });

  it("確認瀏覽器 subscription 使用目前的 VAPID public key", () => {
    const currentKey = urlBase64ToUint8Array("AQIDBA").buffer;
    const subscription = {
      options: { applicationServerKey: currentKey },
    } as PushSubscription;

    expect(pushSubscriptionUsesVapidKey(subscription, "AQIDBA")).toBe(true);
    expect(pushSubscriptionUsesVapidKey(subscription, "AQIDBQ")).toBe(false);
    expect(
      pushSubscriptionUsesVapidKey(
        { options: { applicationServerKey: null } } as PushSubscription,
        "AQIDBA",
      ),
    ).toBe(false);
  });

  it("同步 payload 保留本機提醒設定並附加 IANA 時區", () => {
    const payload = reminderSettingsPayload(defaultReminderSettings);
    expect(payload).toMatchObject(defaultReminderSettings);
    expect(payload.timeZone.length).toBeGreaterThan(0);
  });

  it("只用不含身分或喝水資料的旗標排程雲端清理", () => {
    expect(hasPendingCloudCleanup()).toBe(false);
    expect(scheduleCloudCleanup()).toBe(true);
    expect(scheduleCloudCleanup()).toBe(false);
    expect(hasPendingCloudCleanup()).toBe(true);

    clearPendingCloudCleanup();
    expect(hasPendingCloudCleanup()).toBe(false);
  });

  it("拒絕過大的推播金鑰與無效的到期時間", () => {
    const valid = {
      endpoint: "https://fcm.googleapis.com/fcm/send/subscription",
      expirationTime: null,
      keys: { p256dh: "p256dh", auth: "auth" },
    };

    expect(isPushSubscriptionInput(valid)).toBe(true);
    expect(
      isPushSubscriptionInput({
        endpoint: valid.endpoint,
        keys: valid.keys,
      }),
    ).toBe(true);
    expect(
      isPushSubscriptionInput({
        ...valid,
        expirationTime: -1,
      }),
    ).toBe(false);
    expect(
      isPushSubscriptionInput({
        ...valid,
        keys: { ...valid.keys, p256dh: "x".repeat(513) },
      }),
    ).toBe(false);
  });

  it("測試通知只接受長度正常的 HTTPS 推播網址", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/current")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/current")).toBe(false);
    expect(
      isPushEndpoint(`https://fcm.googleapis.com/${"x".repeat(2049)}`),
    ).toBe(false);
  });

  it.each([
    "https://fcm.googleapis.com/fcm/send/abc:APA91b-x_y",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAAA",
    "https://web.push.apple.com/QGx3-abc_123",
    "https://wns2-pn1p.notify.windows.com/w/?token=BQYAAAB%2bx%3d",
  ])("接受瀏覽器真正使用的推播服務：%s", (endpoint) => {
    expect(isPushEndpoint(endpoint)).toBe(true);
  });

  it.each([
    "https://attacker.example/x",
    "https://127.0.0.1/x",
    "https://169.254.169.254/latest",
    "https://localhost:8443/admin",
    "https://fcm.googleapis.com:8443/x",
    "https://user:pw@fcm.googleapis.com/x",
    "https://fcm.googleapis.com@attacker.example/x",
    "https://fcm.googleapis.com.attacker.example/x",
    "https://attacker.example/fcm.googleapis.com/x",
    "https://attacker.example\\@fcm.googleapis.com/x",
    "https://attacker.example%2f.push.apple.com/x",
    "https://attacker.example*.push.apple.com/x",
    "https://attacker.example#.push.apple.com/x",
    "https://evilpush.apple.com/x",
    "https://push.apple.com.attacker.example/x",
    "https://fcm.googleapis.com/x\r\nHost: attacker.example",
    " https://fcm.googleapis.com/x",
    "https://fcm.googleapis.com",
  ])("拒絕不是推播服務或刻意混淆的網址：%s", (endpoint) => {
    expect(isPushEndpoint(endpoint)).toBe(false);
  });

  it("提醒開始與結束時間只接受整點或半點", () => {
    const valid = {
      enabled: true,
      startTime: "07:30",
      endTime: "23:00",
      intervalMinutes: 30,
      timeZone: "Asia/Taipei",
    };

    expect(isReminderSettingsInput(valid)).toBe(true);
    expect(isReminderSettingsInput({ ...valid, startTime: "07:15" })).toBe(
      false,
    );
  });
});

describe("CloudReminderCard", () => {
  it("以雲端開啟狀態覆蓋本機關閉狀態，並可真正關閉", async () => {
    const dispatch = vi.fn();
    const disableReminders = vi.fn().mockResolvedValue(undefined);
    const serverSettings = {
      enabled: true,
      startTime: "08:00",
      endTime: "22:00",
      intervalMinutes: 90 as const,
    };
    render(
      <CloudReminderCard
        settings={defaultReminderSettings}
        dispatch={dispatch}
        cloud={cloud({
          subscriptionActive: true,
          serverSettings,
          disableReminders,
        })}
        pwa={{
          canInstall: false,
          installMode: "none",
          install: vi.fn(),
          isInstalled: true,
        }}
      />,
    );

    const toggle = screen.getByRole("checkbox", {
      name: "切換喝水提醒",
    }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({
        type: "updateReminderSettings",
        settings: serverSettings,
      }),
    );
    dispatch.mockClear();

    fireEvent.click(toggle);

    await waitFor(() =>
      expect(disableReminders).toHaveBeenCalledWith({
        ...serverSettings,
        enabled: false,
      }),
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: "updateReminderSettings",
      settings: { ...serverSettings, enabled: false },
    });
  });

  it("以雲端關閉狀態校正仍顯示開啟的本機設定", async () => {
    const dispatch = vi.fn();
    const serverSettings = { ...defaultReminderSettings, enabled: false };
    render(
      <CloudReminderCard
        settings={{ ...defaultReminderSettings, enabled: true }}
        dispatch={dispatch}
        cloud={cloud({ subscriptionActive: true, serverSettings })}
        pwa={{
          canInstall: false,
          installMode: "none",
          install: vi.fn(),
          isInstalled: true,
        }}
      />,
    );

    const toggle = screen.getByRole("checkbox", {
      name: "切換喝水提醒",
    }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({
        type: "updateReminderSettings",
        settings: serverSettings,
      }),
    );
  });

  it("iPhone 尚未安裝時先顯示加入主畫面步驟", () => {
    render(
      <CloudReminderCard
        settings={defaultReminderSettings}
        dispatch={vi.fn()}
        cloud={cloud()}
        pwa={{
          canInstall: true,
          installMode: "ios-safari",
          install: vi.fn(),
          isInstalled: false,
        }}
      />,
    );

    expect(screen.getByText("先安裝到 iPhone 主畫面")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "允許通知並開啟提醒" }),
    ).toBeNull();
  });

  it("已加入且可推播時由明確按鈕要求通知權限", () => {
    const enableReminders = vi.fn().mockResolvedValue(undefined);
    render(
      <CloudReminderCard
        settings={defaultReminderSettings}
        dispatch={vi.fn()}
        cloud={cloud({ enableReminders })}
        pwa={{
          canInstall: false,
          installMode: "none",
          install: vi.fn(),
          isInstalled: true,
        }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "允許通知並開啟提醒" }),
    );
    expect(enableReminders).toHaveBeenCalledWith({
      ...defaultReminderSettings,
      enabled: true,
    });
  });

  it("邀請其他裝置獨立成卡片，且只有 owner 顯示", () => {
    const createInvite = vi.fn().mockResolvedValue({
      code: "ABCD-EF12-3456-789A-BCDE",
      expiresAt: "2026-07-27T00:00:00.000Z",
    });
    const { rerender } = render(
      <>
        <CloudReminderCard
          settings={defaultReminderSettings}
          dispatch={vi.fn()}
          cloud={cloud({ membershipRole: "owner", createInvite })}
          pwa={{
            canInstall: false,
            installMode: "none",
            install: vi.fn(),
            isInstalled: true,
          }}
        />
        <OwnerInviteCard
          cloud={cloud({ membershipRole: "owner", createInvite })}
        />
      </>,
    );

    const reminderCard = screen
      .getByRole("heading", { name: "喝水提醒" })
      .closest("section")!;
    const inviteCard = screen
      .getByRole("heading", { name: "邀請其他裝置" })
      .closest("section")!;
    expect(reminderCard).not.toBe(inviteCard);
    expect(reminderCard.contains(inviteCard)).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "產生邀請碼" }));
    expect(createInvite).toHaveBeenCalledTimes(1);

    rerender(
      <OwnerInviteCard cloud={cloud({ membershipRole: "member" })} />,
    );
    expect(screen.queryByRole("button", { name: "產生邀請碼" })).toBeNull();
  });

  it("owner 要再確認一次才會移除裝置，而且不能移除自己", async () => {
    const listMembers = vi.fn().mockResolvedValue([
      { id: "owner-id", role: "owner", joinedAt: "2026-07-27T00:00:00Z", remindersEnabled: true, pushHost: "web.push.apple.com" },
      { id: "member-id", role: "member", joinedAt: "2026-08-01T00:00:00Z", remindersEnabled: true, pushHost: "web.push.apple.com" },
    ]);
    const removeMember = vi.fn().mockRejectedValueOnce(new Error("暫時無法管理裝置。")).mockResolvedValue(undefined);
    const { rerender } = render(
      <MemberDevicesCard cloud={cloud({ membershipRole: "owner", listMembers, removeMember })} />,
    );
    expect(listMembers).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "查看裝置" }));
    await screen.findByText("Apple");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^移除/ })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "移除 Apple" }));
    expect(removeMember).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("button", { name: "確定移除" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "移除 Apple" }));
    fireEvent.click(screen.getByRole("button", { name: "確定移除" }));
    expect((await screen.findByRole("alert")).textContent).toBe("暫時無法管理裝置。");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "移除 Apple" }));
    fireEvent.click(screen.getByRole("button", { name: "確定移除" }));
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
    expect(removeMember).toHaveBeenLastCalledWith("member-id");

    rerender(<MemberDevicesCard cloud={cloud({ membershipRole: "member" })} />);
    expect(screen.queryByRole("heading", { name: "已加入的裝置" })).toBeNull();
  });

  it("裝置編號只接受 UUID", () => {
    expect(isUuid("00000000-0000-0000-0000-000000000001")).toBe(true);
    for (const value of ["", "x", "00000000-0000-0000-0000-000000000001'", null, 1]) {
      expect(isUuid(value)).toBe(false);
    }
  });

  it("顯示下次通知時間，並可立刻傳送測試通知", () => {
    const testReminder = vi.fn().mockResolvedValue(undefined);
    render(
      <CloudReminderCard
        settings={{ ...defaultReminderSettings, enabled: true }}
        dispatch={vi.fn()}
        cloud={cloud({
          notificationPermission: "granted",
          subscriptionActive: true,
          nextReminderAt: "2026-08-29T05:30:00.000Z",
          testReminder,
        })}
        pwa={{
          canInstall: false,
          installMode: "none",
          install: vi.fn(),
          isInstalled: true,
        }}
      />,
    );

    expect(screen.getByText("下次通知時間")).toBeTruthy();
    expect(screen.getByText(/8.*29/)).toBeTruthy();
    const startTime = screen.getByLabelText("每日開始時間");
    const endTime = screen.getByLabelText("每日結束時間");
    expect(startTime.tagName).toBe("SELECT");
    expect(endTime.tagName).toBe("SELECT");
    expect(startTime.querySelectorAll("option")).toHaveLength(48);
    expect(endTime.querySelectorAll("option")).toHaveLength(48);
    expect(startTime.querySelector('option[value="07:15"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "測試通知" }));
    expect(testReminder).toHaveBeenCalledTimes(1);
  });
});
