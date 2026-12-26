import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ensureBrowserPushSubscription,
  fetchCloudAccountSnapshot,
  getBrowserPushSubscription,
  invokeCreateInvite,
  invokeDeleteCloudIdentity,
  invokeMembersFunction,
  invokeRedeemInvite,
  invokeRegisterPush,
  invokeSyncReminderSettings,
  invokeTestReminder,
  unsubscribeBrowserPush,
} from "./cloud";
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
  scheduleCloudCleanup,
} from "./cloudUtils";
import { translate, type TranslationKey } from "./i18n";
import {
  cloudConfiguration,
  getSupabaseClient,
  isCloudConfigured,
} from "./supabaseClient";
import type { AppLanguage, ReminderSettings } from "./types";
import { getErrorMessage } from "./utils/platform";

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
  const languageRef = useRef(language);
  languageRef.current = language;
  const mountedRef = useRef(false);
  const refreshSeqRef = useRef(0);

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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !isOnline || hasPendingCloudCleanup()) {
      setLoading(false);
      return;
    }

    const seq = ++refreshSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const snapshot = await fetchCloudAccountSnapshot(supabase);
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      if (!snapshot.hasSession) {
        setMembershipRole(null);
        setSubscriptionActive(false);
        setServerSettings(null);
        setNextReminderAt(null);
        return;
      }
      setMembershipRole(snapshot.role);
      setNotificationPermission(currentNotificationPermission());
      setServerSettings(snapshot.serverSettings);
      setNextReminderAt(snapshot.nextReminderAt);
      setSubscriptionActive(snapshot.subscriptionActive);
    } catch {
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setSubscriptionActive(false);
      setError(translate(languageRef.current, "cloud.readFailed"));
    } finally {
      if (mountedRef.current && seq === refreshSeqRef.current) {
        setLoading(false);
      }
    }
  }, [isOnline]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runBusy = useCallback(
    async <T,>(
      operation: () => Promise<T>,
      fallbackKey: TranslationKey = "cloud.operationFailed",
    ): Promise<T> => {
      setBusy(true);
      setError(null);
      try {
        return await operation();
      } catch (caught) {
        const message = getErrorMessage(caught, t(fallbackKey));
        setError(message);
        throw new Error(message);
      } finally {
        setBusy(false);
      }
    },
    [t],
  );

  const redeemInvite = useCallback(
    async (code: string, captchaToken: string) => {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error(t("cloud.notConfigured"));
      if (!isOnline) throw new Error(t("cloud.onlineToRedeem"));
      if (!captchaToken) throw new Error(t("cloud.completeSecurity"));

      await runBusy(async () => {
        const role = await invokeRedeemInvite(
          supabase,
          code,
          captchaToken,
          language,
        );
        setMembershipRole(role);
      }, "cloud.redeemFailed");
    },
    [isOnline, language, runBusy, t],
  );

  const createInvite = useCallback(async (): Promise<GeneratedInvite> => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error(t("cloud.notConfigured"));
    if (!isOnline) throw new Error(t("cloud.onlineToCreate"));

    return runBusy(async () => {
      const invite = await invokeCreateInvite(supabase, language);
      setGeneratedInvite(invite);
      return invite;
    }, "cloud.createFailed");
  }, [isOnline, language, runBusy, t]);

  const listMembers = useCallback(async (): Promise<MemberDevice[]> => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error(t("cloud.notConfigured"));
    if (!isOnline) throw new Error(t("devices.online"));

    const data = await invokeMembersFunction(
      supabase,
      { method: "GET" },
      "devices.loadFailed",
      language,
    );
    if (!Array.isArray(data?.members)) {
      throw new Error(t("devices.loadFailed"));
    }
    return data.members;
  }, [isOnline, language, t]);

  const removeMember = useCallback(
    async (memberId: string) => {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error(t("cloud.notConfigured"));
      if (!isOnline) throw new Error(t("devices.online"));

      await invokeMembersFunction(
        supabase,
        { method: "DELETE", body: { memberId } },
        "devices.removeFailed",
        language,
      );
    },
    [isOnline, language, t],
  );

  const syncSettings = useCallback(
    async (settings: ReminderSettings) => {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error(t("cloud.notConfigured"));
      if (!isOnline) throw new Error(t("cloud.onlineToSync"));

      const result = await invokeSyncReminderSettings(
        supabase,
        settings,
        language,
      );
      setServerSettings(result.serverSettings);
      setNextReminderAt(result.nextReminderAt);
    },
    [isOnline, language, t],
  );

  const registerBrowserPush = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error(t("cloud.notConfigured"));

    const subscription = await ensureBrowserPushSubscription({
      isInstalled,
      vapidPublicKey: cloudConfiguration.vapidPublicKey,
      language,
      onPermissionChange: setNotificationPermission,
    });
    await invokeRegisterPush(supabase, subscription, language);
    setSubscriptionActive(true);
  }, [isInstalled, language, t]);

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

        const subscription = await getBrowserPushSubscription();
        if (!subscription) {
          setSubscriptionActive(false);
          throw new Error(t("cloud.subscriptionMissing"));
        }
        await invokeTestReminder(supabase, subscription.endpoint, language);
      }),
    [isOnline, language, membershipRole, notificationPermission, runBusy, t],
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

  const resetCloudIdentityState = useCallback(() => {
    clearPendingCloudCleanup();
    setCloudCleanupPending(false);
    setMembershipRole(null);
    setSubscriptionActive(false);
    setServerSettings(null);
    setNextReminderAt(null);
    setGeneratedInvite(null);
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
        resetCloudIdentityState();
        return;
      }

      await invokeDeleteCloudIdentity(supabase, language);
      const { error: signOutError } = await supabase.auth.signOut({
        scope: "local",
      });
      if (signOutError) throw signOutError;
      if (!browserRemoved) throw new Error(t("cloud.browserRemovalFailed"));
      resetCloudIdentityState();
    } catch {
      scheduleCloudCleanup();
      setCloudCleanupPending(true);
      setError(t("cloud.cleanupFailed"));
    } finally {
      setBusy(false);
    }
  }, [isOnline, language, resetCloudIdentityState, t]);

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
      const subscription = await getBrowserPushSubscription();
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
