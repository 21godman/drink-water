import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { translate, type TranslationKey } from "./i18n";
import type {
  CloudReminders,
  GeneratedInvite,
  MemberDevice,
  MembershipRole,
} from "./cloudTypes";
import {
  clearPendingCloudCleanup,
  currentNotificationPermission,
  hasPendingCloudCleanup,
  pushSubscriptionUsesVapidKey,
  reminderSettingsFromCloud,
  reminderSettingsPayload,
  scheduleCloudCleanup,
  supportsWebPush,
  urlBase64ToUint8Array,
} from "./cloudUtils";
import {
  cloudConfiguration,
  getSupabaseClient,
  isCloudConfigured,
} from "./supabaseClient";
import type { AppLanguage, ReminderSettings } from "./types";

type FunctionErrorPayload = {
  error?: { code?: string; message?: string };
};

const SERVER_ERROR_CODE_KEYS: Partial<Record<string, TranslationKey>> = {
  rate_limited: "cloud.error.rateLimited",
  invalid_code: "cloud.error.invalidCode",
  unauthorized: "cloud.error.unauthorized",
  owner_required: "cloud.error.ownerRequired",
  member_not_found: "cloud.error.memberNotFound",
  active_member_required: "cloud.error.activeMemberRequired",
  active_subscription_required: "cloud.error.activeSubscriptionRequired",
  subscription_expired: "cloud.error.subscriptionExpired",
  push_failed: "cloud.error.pushFailed",
  invalid_settings: "cloud.error.invalidSettings",
  invalid_subscription: "cloud.error.invalidSubscription",
  invalid_endpoint: "cloud.error.invalidSubscription",
  invalid_language: "cloud.error.invalidLanguage",
  invalid_member: "cloud.error.invalidMember",
};

async function functionErrorMessage(
  error: unknown,
  fallback: string,
  language: AppLanguage,
): Promise<string> {
  const context = (error as { context?: unknown })?.context;
  if (context instanceof Response) {
    try {
      const payload = await context.clone().json() as FunctionErrorPayload;
      const code = payload.error?.code;
      const key = code ? SERVER_ERROR_CODE_KEYS[code] : undefined;
      if (key) {
        return translate(language, key);
      }
    } catch {
      // Use the stable reader-facing fallback below.
    }
  }
  return fallback;
}

async function browserSubscription(): Promise<PushSubscription | null> {
  if (!supportsWebPush()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

async function unsubscribeBrowserPush(): Promise<boolean> {
  try {
    const subscription = await browserSubscription();
    return !subscription || await subscription.unsubscribe();
  } catch {
    return false;
  }
}

export function useCloudReminders({
  isInstalled,
  isOnline,
  language,
}: {
  isInstalled: boolean;
  isOnline: boolean;
  language: AppLanguage;
}): CloudReminders {
  const t = useCallback(
    (key: TranslationKey) => translate(language, key),
    [language],
  );
  const [loading, setLoading] = useState(isCloudConfigured);
  const [busy, setBusy] = useState(false);
  const [membershipRole, setMembershipRole] =
    useState<MembershipRole | null>(null);
  const [notificationPermission, setNotificationPermission] = useState(
    currentNotificationPermission,
  );
  const [subscriptionActive, setSubscriptionActive] = useState(false);
  const [serverSettings, setServerSettings] =
    useState<ReminderSettings | null>(null);
  const [nextReminderAt, setNextReminderAt] = useState<string | null>(null);
  const [cloudCleanupPending, setCloudCleanupPending] = useState(
    hasPendingCloudCleanup,
  );
  const [generatedInvite, setGeneratedInvite] =
    useState<GeneratedInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const removalTaskRef = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }
    if (!isOnline) {
      setLoading(false);
      return;
    }
    if (hasPendingCloudCleanup()) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setMembershipRole(null);
        setSubscriptionActive(false);
        setServerSettings(null);
        setNextReminderAt(null);
        return;
      }

      const { data, error: membershipError } = await supabase
        .from("members")
        .select("role")
        .maybeSingle();
      if (membershipError) throw membershipError;
      const role =
        data?.role === "owner" || data?.role === "member"
          ? data.role
          : null;
      setMembershipRole(role);
      setNotificationPermission(currentNotificationPermission());
      setSubscriptionActive(false);
      if (!role) {
        setServerSettings(null);
        setNextReminderAt(null);
        return;
      }

      const { data: preference, error: preferenceError } = await supabase
        .from("reminder_preferences")
        .select(
          "enabled, start_time, end_time, interval_minutes, next_reminder_at",
        )
        .maybeSingle();
      if (preferenceError) throw preferenceError;
      if (!preference) {
        setServerSettings(null);
        setNextReminderAt(null);
      } else {
        const parsedSettings = reminderSettingsFromCloud(preference);
        if (!parsedSettings) throw new Error("invalid_reminder_settings");
        setServerSettings(parsedSettings);
        setNextReminderAt(
          parsedSettings.enabled &&
            typeof preference.next_reminder_at === "string" &&
            !Number.isNaN(new Date(preference.next_reminder_at).getTime())
            ? preference.next_reminder_at
            : null,
        );
      }

      const subscription = await browserSubscription();
      if (
        !subscription ||
        !pushSubscriptionUsesVapidKey(
          subscription,
          cloudConfiguration.vapidPublicKey,
        )
      ) {
        return;
      }

      const { data: serverSubscription, error: subscriptionError } =
        await supabase
          .from("push_subscriptions")
          .select("disabled_at")
          .eq("endpoint", subscription.endpoint)
          .maybeSingle();
      if (subscriptionError) throw subscriptionError;
      setSubscriptionActive(
        Boolean(serverSubscription && serverSubscription.disabled_at === null),
      );
    } catch {
      setSubscriptionActive(false);
      setError(t("cloud.readFailed"));
    } finally {
      setLoading(false);
    }
  }, [isOnline, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const redeemInvite = useCallback(
    async (code: string, captchaToken: string) => {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error(t("cloud.notConfigured"));
      if (!isOnline) throw new Error(t("cloud.onlineToRedeem"));
      if (!captchaToken) throw new Error(t("cloud.completeSecurity"));

      setBusy(true);
      setError(null);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          const { error: signInError } = await supabase.auth.signInAnonymously({
            options: { captchaToken },
          });
          if (signInError) throw new Error(t("cloud.identityFailed"));
        }

        const { data, error: redeemError } =
          await supabase.functions.invoke("redeem-invite", {
            body: { code },
          });
        if (redeemError) {
          throw new Error(
            await functionErrorMessage(
              redeemError,
              t("cloud.redeemFailed"),
              language,
            ),
          );
        }
        const role = data?.membership?.role;
        if (role !== "owner" && role !== "member") {
          throw new Error(t("cloud.invalidRole"));
        }
        setMembershipRole(role);
      } catch (caught) {
        const message =
          caught instanceof Error ? caught.message : t("cloud.redeemFailed");
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [isOnline, language, t],
  );

  const createInvite = useCallback(async (): Promise<GeneratedInvite> => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error(t("cloud.notConfigured"));
    if (!isOnline) throw new Error(t("cloud.onlineToCreate"));
    setBusy(true);
    setError(null);
    try {
      const { data, error: inviteError } =
        await supabase.functions.invoke("create-invite", { body: {} });
      if (inviteError) {
        throw new Error(
          await functionErrorMessage(
            inviteError,
            t("cloud.createFailed"),
            language,
          ),
        );
      }
      if (
        typeof data?.code !== "string" ||
        typeof data?.expiresAt !== "string"
      ) {
        throw new Error(t("cloud.invalidInvite"));
      }
      const invite = { code: data.code, expiresAt: data.expiresAt };
      setGeneratedInvite(invite);
      return invite;
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : t("cloud.createFailed");
      setError(message);
      throw new Error(message);
    } finally {
      setBusy(false);
    }
  }, [isOnline, language, t]);

  const invokeMembers = useCallback(
    async (
      options: { method: "GET" } | {
        method: "DELETE";
        body: { memberId: string };
      },
      failed: TranslationKey,
    ) => {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error(t("cloud.notConfigured"));
      if (!isOnline) throw new Error(t("devices.online"));
      const { data, error: membersError } =
        await supabase.functions.invoke("members", options);
      if (membersError) {
        throw new Error(
          await functionErrorMessage(membersError, t(failed), language),
        );
      }
      return data;
    },
    [isOnline, language, t],
  );

  const listMembers = useCallback(async (): Promise<MemberDevice[]> => {
    const data = await invokeMembers({ method: "GET" }, "devices.loadFailed");
    if (!Array.isArray(data?.members)) {
      throw new Error(t("devices.loadFailed"));
    }
    return data.members;
  }, [invokeMembers, t]);

  const removeMember = useCallback(
    async (memberId: string) => {
      await invokeMembers(
        { method: "DELETE", body: { memberId } },
        "devices.removeFailed",
      );
    },
    [invokeMembers],
  );

  const syncSettings = useCallback(
    async (settings: ReminderSettings) => {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error(t("cloud.notConfigured"));
      if (!isOnline) throw new Error(t("cloud.onlineToSync"));
      const { data, error: syncError } = await supabase.functions.invoke(
        "sync-reminder-settings",
        { body: reminderSettingsPayload(settings) },
      );
      if (syncError) {
        throw new Error(
          await functionErrorMessage(
            syncError,
            t("cloud.syncFailed"),
            language,
          ),
        );
      }
      const parsedSettings = reminderSettingsFromCloud(data?.settings);
      if (
        !parsedSettings ||
        parsedSettings.enabled !== settings.enabled ||
        parsedSettings.startTime !== settings.startTime ||
        parsedSettings.endTime !== settings.endTime ||
        parsedSettings.intervalMinutes !== settings.intervalMinutes
      ) {
        throw new Error(t("cloud.syncFailed"));
      }
      setServerSettings(parsedSettings);
      setNextReminderAt(
        parsedSettings.enabled &&
          typeof data.settings.next_reminder_at === "string" &&
          !Number.isNaN(new Date(data.settings.next_reminder_at).getTime())
          ? data.settings.next_reminder_at
          : null,
      );
    },
    [isOnline, language, t],
  );

  const registerBrowserPush = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error(t("cloud.notConfigured"));
    if (!supportsWebPush()) {
      throw new Error(t("cloud.unsupported"));
    }
    const iosDevice =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (iosDevice && !isInstalled) {
      throw new Error(t("cloud.installFirst"));
    }

    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }
    setNotificationPermission(permission);
    if (permission !== "granted") {
      throw new Error(
        permission === "denied"
          ? t("cloud.permissionDenied")
          : t("cloud.permissionRequired"),
      );
    }

    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      throw new Error(
        t("cloud.workerNotReady"),
      );
    }
    let existing = await registration.pushManager.getSubscription();
    if (
      existing &&
      !pushSubscriptionUsesVapidKey(
        existing,
        cloudConfiguration.vapidPublicKey,
      )
    ) {
      const removed = await existing.unsubscribe();
      if (!removed) {
        throw new Error(t("cloud.keyUpdateFailed"));
      }
      existing = null;
    }
    const subscription =
      existing ??
      await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          cloudConfiguration.vapidPublicKey,
        ),
      });

    const { error: registerError } = await supabase.functions.invoke(
      "register-push",
      { body: { subscription: subscription.toJSON(), language } },
    );
    if (registerError) {
      throw new Error(
        await functionErrorMessage(
          registerError,
          t("cloud.registerFailed"),
          language,
        ),
      );
    }
    setSubscriptionActive(true);
  }, [isInstalled, language, t]);

  const runBusy = useCallback(async (operation: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await operation();
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : t("cloud.operationFailed");
      setError(message);
      throw new Error(message);
    } finally {
      setBusy(false);
    }
  }, [t]);

  const enableReminders = useCallback(
    (settings: ReminderSettings) =>
      runBusy(async () => {
        if (!membershipRole) throw new Error(t("cloud.inviteRequired"));
        await registerBrowserPush();
        await syncSettings({ ...settings, enabled: true });
      }),
    [membershipRole, registerBrowserPush, runBusy, syncSettings, t],
  );

  const disableReminders = useCallback(
    (settings: ReminderSettings) =>
      runBusy(async () => {
        if (!membershipRole) throw new Error(t("cloud.inviteRequired"));
        await syncSettings({ ...settings, enabled: false });
      }),
    [membershipRole, runBusy, syncSettings, t],
  );

  const saveReminderSettings = useCallback(
    (settings: ReminderSettings) =>
      runBusy(async () => {
        if (!membershipRole) throw new Error(t("cloud.inviteRequired"));
        await syncSettings(settings);
      }),
    [membershipRole, runBusy, syncSettings, t],
  );

  const testReminder = useCallback(
    () =>
      runBusy(async () => {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error(t("cloud.notConfigured"));
        if (!isOnline) throw new Error(t("cloud.onlineToTest"));
        if (!membershipRole) throw new Error(t("cloud.inviteRequired"));
        if (notificationPermission !== "granted") {
          throw new Error(t("cloud.allowNotifications"));
        }

        const subscription = await browserSubscription();
        if (!subscription) {
          setSubscriptionActive(false);
          throw new Error(t("cloud.subscriptionMissing"));
        }

        const { data, error: testError } = await supabase.functions.invoke(
          "test-reminder",
          { body: { endpoint: subscription.endpoint, language } },
        );
        if (testError) {
          throw new Error(
            await functionErrorMessage(
              testError,
              t("cloud.testFailed"),
              language,
            ),
          );
        }
        if (data?.sent !== true) {
          throw new Error(t("cloud.testUnconfirmed"));
        }
      }),
    [
      isOnline,
      membershipRole,
      notificationPermission,
      runBusy,
      language,
      t,
    ],
  );

  const prepareCloudIdentityRemoval = useCallback(() => {
    if (!isCloudConfigured) return false;
    const newlyScheduled = scheduleCloudCleanup();
    setCloudCleanupPending(true);
    return newlyScheduled;
  }, []);

  const cancelCloudIdentityRemoval = useCallback(() => {
    clearPendingCloudCleanup();
    setCloudCleanupPending(false);
  }, []);

  const runCloudIdentityRemoval = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      clearPendingCloudCleanup();
      setCloudCleanupPending(false);
      return;
    }
    if (!isOnline) {
      setCloudCleanupPending(true);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      // Stop notifications on this device first. This needs no session, and the
      // push service then rejects the old endpoint even if the server call fails.
      const browserRemoved = await unsubscribeBrowserPush();

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      // A network failure is not the same as having no session: keep the retry.
      if (isAuthRetryableFetchError(sessionError)) throw sessionError;
      if (!session) {
        if (!browserRemoved) throw new Error(t("cloud.browserRemovalFailed"));
        clearPendingCloudCleanup();
        setCloudCleanupPending(false);
        setMembershipRole(null);
        setSubscriptionActive(false);
        setServerSettings(null);
        setNextReminderAt(null);
        setGeneratedInvite(null);
        return;
      }

      const { error: disableError } = await supabase.functions.invoke(
        "register-push",
        { method: "DELETE" },
      );
      if (disableError) {
        throw new Error(
          await functionErrorMessage(
            disableError,
            t("cloud.serverRemovalFailed"),
            language,
          ),
        );
      }
      const { error: signOutError } = await supabase.auth.signOut({
        scope: "local",
      });
      if (signOutError) throw signOutError;
      if (!browserRemoved) throw new Error(t("cloud.browserRemovalFailed"));
      clearPendingCloudCleanup();
      setCloudCleanupPending(false);
      setMembershipRole(null);
      setSubscriptionActive(false);
      setServerSettings(null);
      setNextReminderAt(null);
      setGeneratedInvite(null);
    } catch {
      scheduleCloudCleanup();
      setCloudCleanupPending(true);
      setError(t("cloud.cleanupFailed"));
    } finally {
      setBusy(false);
    }
  }, [isOnline, language, t]);

  // Clearing data also resets the language, which reruns the retry effect below
  // while the first removal is still going. Both callers share one run.
  const removeCloudIdentity = useCallback(() => {
    removalTaskRef.current ??= runCloudIdentityRemoval().finally(() => {
      removalTaskRef.current = null;
    });
    return removalTaskRef.current;
  }, [runCloudIdentityRemoval]);

  useEffect(() => {
    if (!isOnline || loading || !hasPendingCloudCleanup()) return;
    void removeCloudIdentity();
  }, [isOnline, loading, removeCloudIdentity]);

  useEffect(() => {
    if (
      !isOnline ||
      loading ||
      cloudCleanupPending ||
      !membershipRole ||
      !subscriptionActive
    ) {
      return;
    }

    let cancelled = false;
    void (async () => {
      const supabase = getSupabaseClient();
      const subscription = await browserSubscription();
      if (!supabase || !subscription) return;

      const { error: registerError } = await supabase.functions.invoke(
        "register-push",
        { body: { subscription: subscription.toJSON(), language } },
      );
      if (!cancelled && registerError) {
        setError(t("cloud.registerFailed"));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    cloudCleanupPending,
    isOnline,
    language,
    loading,
    membershipRole,
    subscriptionActive,
    t,
  ]);

  return {
    configured: isCloudConfigured,
    loading,
    busy,
    membershipRole,
    notificationPermission,
    subscriptionActive,
    serverSettings,
    nextReminderAt,
    cloudCleanupPending,
    generatedInvite,
    error,
    redeemInvite,
    createInvite,
    clearGeneratedInvite: () => setGeneratedInvite(null),
    listMembers,
    removeMember,
    enableReminders,
    disableReminders,
    saveReminderSettings,
    testReminder,
    prepareCloudIdentityRemoval,
    cancelCloudIdentityRemoval,
    removeCloudIdentity,
    clearError: () => setError(null),
  };
}
